#!/usr/bin/env node
// Yerli (Android/iOS) uygunluk denetimi. Ölçüt yanındaki yerli.json dosyasıdır; bu betik masalar ve tavlalar depolarında aynıdır.
// Kullanım:
//   node tools/yerli-denetle.js                 : oyunlar.json'daki, deponun yanında duran bütün oyunları denetler
//   node tools/yerli-denetle.js ../bizingo ...  : verilen oyun klasörlerini denetler
//   node tools/yerli-denetle.js --kendi         : yalnız yerli.json'u denetler (oyun aramaz)
// Çıkış: sorun varsa 1. Hiçbir şeyi değiştirmez; düzeltme iş akışı dosyalarında elle yapılır.
'use strict';
const fs = require('fs'), path = require('path');
const KOK = path.join(__dirname, '..'), Y = JSON.parse(fs.readFileSync(path.join(KOK, 'yerli.json'), 'utf8'));
const argv = process.argv.slice(2);
let kotu = 0, uyari = 0;
const bak = (ok, ad, ek) => { if (!ok) kotu++; console.log('  ' + (ok ? 'tamam  ' : 'SORUN  ') + ad + (ek ? ' · ' + ek : '')); };
const not = (ad, ek) => { uyari++; console.log('  not    ' + ad + (ek ? ' · ' + ek : '')); };
const oku = f => { try { return fs.readFileSync(f, 'utf8'); } catch (e) { return null; } };
const varmi = f => fs.existsSync(f);

// ---- yerli.json'un kendisi
function kendi() {
  console.log('yerli.json (ölçüt, ' + Y.guncelleme + ')');
  bak(Y.android.hedefApi >= 36, 'Android hedef API en az 36', 'şu an ' + Y.android.hedefApi);
  bak(Y.android.derlemeApi >= Y.android.hedefApi, 'derleme API hedeften küçük değil');
  bak(Y.ios.enAzSdk >= 26, 'iOS en az SDK 26', 'şu an ' + Y.ios.enAzSdk);
  bak(/^\d+\.\d+\.\d+$/.test(Y.capacitor), 'Capacitor sürümü yazılmış', Y.capacitor);
  bak(Array.isArray(Y.android.sdkPaketleri) && Y.android.sdkPaketleri.some(p => p === 'platforms;android-' + Y.android.hedefApi), 'SDK paket listesi hedef API ile uyumlu');
}

// ---- bir oyun
function oyunDenetle(kok) {
  const ad = path.basename(path.resolve(kok));
  console.log('\n' + ad + '  (' + kok + ')');
  if (!varmi(kok)) { bak(false, 'klasör yok'); return; }
  const pj = oku(path.join(kok, 'package.json'));
  if (!pj) { bak(false, 'package.json yok'); return; }
  const P = JSON.parse(pj), dep = Object.assign({}, P.dependencies, P.devDependencies);
  // Capacitor çekirdeği tek sürümde ilerler; eklentilerin (app, haptics, status-bar...) kendi sürümleri vardır, onlar denetlenmez.
  const CEKIRDEK = ['@capacitor/core', '@capacitor/cli', '@capacitor/android', '@capacitor/ios'];
  const capAd = CEKIRDEK.filter(k => dep[k]);
  const enaz = (s, h) => { const a = String(s).replace(/^[\^~]/, '').split('.').map(Number), b = h.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); } return true; };
  bak(capAd.length > 0, 'Capacitor çekirdeği kurulu', capAd.map(k => k.split('/')[1]).join(', '));
  const eskiCap = capAd.filter(k => !enaz(dep[k], Y.capacitor));
  bak(!eskiCap.length, 'Capacitor paketleri en az ' + Y.capacitor, eskiCap.map(k => k + ' ' + dep[k]).join(', '));

  // iş akışları
  const wd = path.join(kok, '.github', 'workflows');
  const wf = varmi(wd) ? fs.readdirSync(wd).filter(f => /\.ya?ml$/.test(f)) : [];
  bak(wf.length > 0, 'iş akışı var', wf.join(', '));
  const metin = {}; wf.forEach(f => { metin[f] = oku(path.join(wd, f)) || ''; });
  const andF = wf.filter(f => /android/i.test(f) || /\bubuntu-/.test(metin[f]));
  const iosF = wf.filter(f => /ios/i.test(f) || /xcodebuild/.test(metin[f]));

  // kilit dosyası: npm ci varsa package-lock.json zorunlu
  const ci = wf.some(f => /npm ci\b/.test(metin[f])), kilit = varmi(path.join(kok, 'package-lock.json'));
  bak(!ci || kilit, 'npm ci kullanan iş akışı için package-lock.json var');
  if (kilit) {
    const L = JSON.parse(oku(path.join(kok, 'package-lock.json'))).packages || {};
    const eski = capAd.filter(k => L['node_modules/' + k] && !enaz(L['node_modules/' + k].version, Y.capacitor));
    bak(!eski.length, 'kilit dosyası en az Capacitor ' + Y.capacitor, eski.map(k => k + ' ' + L['node_modules/' + k].version).join(', '));
  } else if (!ci) not('kilit dosyası yok (npm install ile en yeni 8.x kurulur)');

  // Android
  andF.forEach(f => {
    const s = metin[f];
    bak(new RegExp('runs-on: ' + Y.android.kosucu).test(s), f + ': koşucu ' + Y.android.kosucu);
    bak(new RegExp('java-version:?\\s*' + Y.android.java).test(s), f + ': Java ' + Y.android.java);
    bak(new RegExp('node-version:?\\s*' + Y.node).test(s), f + ': Node ' + Y.node);
    bak(s.includes('platforms;android-' + Y.android.hedefApi), f + ': SDK platform ' + Y.android.hedefApi + ' kuruluyor');
  });
  // iOS
  iosF.forEach(f => {
    const s = metin[f];
    bak(new RegExp('runs-on: ' + Y.ios.kosucu).test(s), f + ': koşucu ' + Y.ios.kosucu, /runs-on: (\S+)/.test(s) ? 'şu an ' + s.match(/runs-on: (\S+)/)[1] : '');
    bak(/-showsdks/.test(s) && new RegExp('\\b' + Y.ios.enAzSdk + '\\b').test(s), f + ': SDK sürümü derlemeden önce denetleniyor (en az ' + Y.ios.enAzSdk + ')');
  });

  // depoda duran yerli klasörler
  const vg = oku(path.join(kok, 'android', 'variables.gradle'));
  if (vg) {
    const say = k => { const m = vg.match(new RegExp(k + '\\s*=\\s*(\\d+)')); return m ? +m[1] : null; };
    bak(say('targetSdkVersion') >= Y.android.hedefApi, 'android/variables.gradle hedef API', 'şu an ' + say('targetSdkVersion'));
    bak(say('compileSdkVersion') >= Y.android.derlemeApi, 'android/variables.gradle derleme API', 'şu an ' + say('compileSdkVersion'));
    bak(say('minSdkVersion') >= Y.android.enAzApi, 'android/variables.gradle en az API', 'şu an ' + say('minSdkVersion'));
    const gw = oku(path.join(kok, 'android', 'gradle', 'wrapper', 'gradle-wrapper.properties')) || '';
    const gv = (gw.match(/gradle-([0-9.]+)-/) || [])[1];
    bak(!gv || enaz(gv, Y.android.gradle), 'Gradle en az ' + Y.android.gradle, 'şu an ' + gv);
    const ag = ((oku(path.join(kok, 'android', 'build.gradle')) || '').match(/com\.android\.tools\.build:gradle:([0-9.]+)/) || [])[1];
    bak(!ag || enaz(ag, Y.android.agp), 'Android Gradle eklentisi en az ' + Y.android.agp, 'şu an ' + ag);
  } else not('android/ klasörü depoda yok (her derlemede cap add ile üretiliyor)');
  const pb = oku(path.join(kok, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj'));
  if (pb) {
    const h = [...pb.matchAll(/IPHONEOS_DEPLOYMENT_TARGET = ([0-9.]+)/g)].map(m => m[1]);
    bak(h.length > 0 && h.every(v => enaz(v, Y.ios.enAzSurum)), 'iOS en düşük sürüm ' + Y.ios.enAzSurum + ' ya da üstü', [...new Set(h)].join(', '));
    // Üst sınır: çalıştığı en düşük iOS fazla yükseltilirse oyun çoğu telefona kurulamaz (SDK ile karıştırılmasın).
    bak(h.every(v => enaz(Y.ios.enCokSurum, v)), 'iOS en düşük sürüm ' + Y.ios.enCokSurum + ' üstüne çıkmamış', [...new Set(h)].join(', '));
  } else not('ios/ klasörü depoda yok (her derlemede cap add ile üretiliyor)');
}

kendi();
if (argv.includes('--kendi')) { bitir(); }
let hedefler = argv.filter(a => !a.startsWith('--'));
if (!hedefler.length) {
  const oj = oku(path.join(KOK, 'oyunlar.json'));
  const L = oj ? JSON.parse(oj) : null, dizi = Array.isArray(L) ? L : (L && (L.oyunlar || L.games)) || [];
  const adlar = dizi.map(o => (typeof o === 'string' ? o : o.klasor || o.id || o.ad)).filter(Boolean);
  hedefler = adlar.map(a => path.join(KOK, '..', a)).filter(varmi);
  if (!hedefler.length) console.log('\n(oyun bulunamadı: depoların yan yana indirilmiş olması gerekir)');
}
hedefler.forEach(oyunDenetle);
bitir();

function bitir() {
  console.log('\n' + (kotu ? kotu + ' sorun var.' : 'Yerli uygunluk denetimi temiz.') + (uyari ? '  (' + uyari + ' not)' : ''));
  process.exit(kotu ? 1 : 0);
}
