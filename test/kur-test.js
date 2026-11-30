// kur.js sınaması: geçici bir "oyun" klasöründe kurulum, denetim, elle değişikliğin yakalanması, ortak deponun ilerlemesi, bekletme ve geri alma.
// Kullanım: node test/kur-test.js   (gerçek modülleri kullanır; ortak depodaki dosyalara dokunmaz: ilerleme denemesi kopya depoda yapılır)
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
const SURUM0 = fs.readFileSync(path.join(__dirname, '..', 'SURUM'), 'utf8').trim();
const KOK = path.join(__dirname, '..'), T = fs.mkdtempSync(path.join(os.tmpdir(), 'masalar-')); let kotu = 0;
const bak = (ok, ad, ek) => { if (!ok) kotu++; console.log((ok ? 'tamam  ' : 'SORUN  ') + ad + (ek ? ' · ' + ek : '')); };
const kopya = (a, b) => cp.execSync('cp -r "' + a + '" "' + b + '"');
// Ortak deponun kopyası (sürüm ilerletme denemesi için) ve boş bir oyun
const depo = path.join(T, 'masalar'); fs.mkdirSync(depo); ['kur.js', 'SURUM', 'oyunlar.json', 'moduller', 'js', 'fonts'].forEach(f => kopya(path.join(KOK, f), path.join(depo, f)));
const oyun = path.join(T, 'deneme'); fs.mkdirSync(oyun);
const calis = a => { try { return { kod: 0, cikti: cp.execSync('node "' + path.join(depo, 'kur.js') + '" ' + a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }; } catch (e) { return { kod: e.status, cikti: String(e.stdout || '') + String(e.stderr || '') }; } };
const ayar = m => fs.writeFileSync(path.join(oyun, 'masalar.json'), JSON.stringify({ oyun: 'izkapan', yollar: { kit: 'kit', oyun: 'game', araclar: 'tools' }, moduller: m }));

ayar({ ag: true, cekirdek: { beklet: { 'shell.js': 'deneme: birleştirilmedi' } } });
let r = calis('"' + oyun + '" --komutsuz');
bak(r.kod === 0 && fs.existsSync(path.join(oyun, 'kit/alpaybora-network.js')) && fs.existsSync(path.join(oyun, 'tools/ag_yerel.py')) && fs.existsSync(path.join(oyun, 'masalar.kilit.json')), 'boş oyuna ilk kurulum', r.cikti.trim().split('\n').pop().trim());
bak(!fs.existsSync(path.join(oyun, 'kit/shell.js')), 'bekletilen dosya kurulmaz');
const kilit = JSON.parse(fs.readFileSync(path.join(oyun, 'masalar.kilit.json'), 'utf8'));
bak(kilit.surum === SURUM0 && kilit.bekleyen['kit/shell.js'] === 'deneme: birleştirilmedi' && !kilit.dosyalar['kit/shell.js'], 'kilit dosyası sürümü ve bekleyeni yazar');
r = calis('"' + oyun + '" --denetle'); bak(r.kod === 0 && /temiz/.test(r.cikti), 'denetim temiz');
const once = fs.readFileSync(path.join(oyun, 'masalar.kilit.json'), 'utf8'); r = calis('"' + oyun + '" --komutsuz'); bak(r.kod === 0 && fs.readFileSync(path.join(oyun, 'masalar.kilit.json'), 'utf8') === once, 'ikinci kurulum hiçbir şeyi değiştirmez');

// Oyunun içinde elle değişiklik: denetim yakalar, kurulum üstüne yazmaz
fs.appendFileSync(path.join(oyun, 'kit/grid.js'), '\n// elle\n');
r = calis('"' + oyun + '" --denetle'); bak(r.kod === 1 && /ELLE\s+kit\/grid\.js/.test(r.cikti), 'elle değişiklik denetimde yakalanır');
r = calis('"' + oyun + '" --komutsuz'); bak(r.kod === 1 && /KURULMADI/.test(r.cikti) && /elle/.test(fs.readFileSync(path.join(oyun, 'kit/grid.js'), 'utf8')), 'kurulum elle değişmiş dosyanın üstüne yazmaz');
// Değişikliği ortak depoya geri al: sonra oyun temizdir
r = calis('"' + oyun + '" --al kit/grid.js'); bak(r.kod === 0 && /elle/.test(fs.readFileSync(path.join(depo, 'moduller/cekirdek/dosyalar/grid.js'), 'utf8')), '--al değişikliği ortak depoya taşır');
r = calis('"' + oyun + '" --komutsuz'); const r2 = calis('"' + oyun + '" --denetle'); bak(r.kod === 0 && r2.kod === 0, 'geri alınınca kurulum ve denetim geçer');

// Ortak depo ilerler: oyun eski kalır, denetim söyler, kurulum günceller
fs.appendFileSync(path.join(depo, 'moduller/cekirdek/dosyalar/ai.js'), '\n// ortak depoda yeni\n'); fs.writeFileSync(path.join(depo, 'SURUM'), '99\n');
r = calis('"' + oyun + '" --denetle'); bak(r.kod === 1 && /ESKİ\s+kit\/ai\.js/.test(r.cikti), 'ortak depo ilerleyince denetim "eski" der');
r = calis('"' + oyun + '" --fark'); bak(/GÜNCEL\s+kit\/ai\.js/.test(r.cikti) && !/yeni/.test(fs.readFileSync(path.join(oyun, 'kit/ai.js'), 'utf8')), '--fark yalnız gösterir, yazmaz');
r = calis('"' + oyun + '" --komutsuz'); bak(r.kod === 0 && /ortak depoda yeni/.test(fs.readFileSync(path.join(oyun, 'kit/ai.js'), 'utf8')) && JSON.parse(fs.readFileSync(path.join(oyun, 'masalar.kilit.json'), 'utf8')).surum === '99', 'kurulum günceller, kilit yeni sürümü yazar');

// Hiç kurulmamış, oyunda farklı duran dosya: sormadan ezilmez
const oyun2 = path.join(T, 'tintema'); fs.mkdirSync(path.join(oyun2, 'www/js'), { recursive: true }); fs.writeFileSync(path.join(oyun2, 'www/js/alpaybora-network.js'), '// oyunun kendi eski kopyası\n');
fs.writeFileSync(path.join(oyun2, 'masalar.json'), JSON.stringify({ oyun: 'tintema', yollar: { kit: 'www/js', araclar: 'tools' }, moduller: { ag: true } }));
r = calis('"' + oyun2 + '" --komutsuz'); bak(r.kod === 1 && /FARKLI/.test(r.cikti) && /eski kopyası/.test(fs.readFileSync(path.join(oyun2, 'www/js/alpaybora-network.js'), 'utf8')), 'oyunda farklı duran dosya sormadan ezilmez');
r = calis('"' + oyun2 + '" --komutsuz --zorla'); bak(r.kod === 0 && /OYUNLAR/.test(fs.readFileSync(path.join(oyun2, 'www/js/alpaybora-network.js'), 'utf8')), '--zorla ile kurulur (yol eşlemesi: www/js)');
// Hepsi: üst klasördeki kayıtlı oyunlar
r = calis('--hepsi "' + T + '" --denetle'); bak(/tintema/.test(r.cikti) && /atlandı: bizingo/.test(r.cikti), '--hepsi kayıtlı oyunları dolaşır, olmayanı atlar');
// Katalog iki dosyada aynı mı (JS ve yerel ayar betiği)
const js = fs.readFileSync(path.join(KOK, 'js/alpaybora-network.js'), 'utf8'), py = fs.readFileSync(path.join(KOK, 'moduller/ag/dosyalar/ag_yerel.py'), 'utf8');
const jsK = [...js.matchAll(/^\s*\{ id: '([a-z]+)', ad: '[^']+', paket: '([^']+)'.*$/gm)].map(m => m[1] + '=' + m[2] + (/gizli: true/.test(m[0]) ? '!' : '')).sort();   // sondaki ! gizli oyunu gösterir
const gz = new Set([...(/GIZLI = \{([^}]*)\}/.exec(py) || ['', ''])[1].matchAll(/'([a-z]+)'/g)].map(m => m[1]));
const pyK = [...(/OYUNLAR = \{([^}]*)\}/.exec(py) || ['', ''])[1].matchAll(/'([a-z]+)': '([^']+)'/g)].map(m => m[1] + '=' + m[2] + (gz.has(m[1]) ? '!' : '')).sort();
bak(jsK.length >= 5 && jsK.join() === pyK.join(), 'Oyun Ağı kataloğu iki dosyada aynı', jsK.length + ' oyun: ' + jsK.join(', '));
fs.rmSync(T, { recursive: true, force: true });
console.log(kotu ? 'SORUNLU ' + kotu : 'kur.js: bütün adımlar tamam'); process.exit(kotu ? 1 : 0);
