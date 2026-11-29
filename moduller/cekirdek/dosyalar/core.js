'use strict';
// Oyun Çekirdeği · temel araçlar: kayıt deposu, ses, titreşim, seslendirme, küçük yardımcılar.
// Ses ve titreşim Çintemani'den, seslendirme ve zafer/yenilgi ezgileri Oyun2'den alındı.
const Kit = { cfg: window.GAMECFG || { id: 'oyun', DEV_TOOLS: true, SAVE_VERSION: 1 } };
initLang(); fixSignedNumbers();

Kit.NS = 'http://www.w3.org/2000/svg';
Kit.$ = s => document.querySelector(s);
Kit.esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
Kit.fmt = n => Number(n).toLocaleString(I18N.locale);
Kit.calm = () => !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
Kit.native = name => { const C = window.Capacitor; return C && C.Plugins && C.Plugins[name] ? C.Plugins[name] : null; };
Kit.svgEl = (name, attrs, parent) => { const e = document.createElementNS(Kit.NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
// Gün hesabı: günlük hediye ve seriler için. Cihaz saati geri alınırsa (clockBack) seri işlemez.
Kit.dayStr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
// Tek yönlü saat (açık kapatma, 21 Kasım 2026): cihaz saati geri alınsa da oyunun saati geri gitmez. Günlük hediye, abonelik süresi,
// süreli hediye, sezon ve günlük sınırlar bu saati kullanır; saati geri alıp hediyeyi yeniden almak ya da süreyi uzatmak işe yaramaz.
Kit.clock = { max: 0 };
Kit.now = () => { const t = Date.now(); if (t > Kit.clock.max) Kit.clock.max = t; return Kit.clock.max; };
Kit.today = () => Kit.dayStr(new Date(Kit.now()));
Kit.yesterday = () => { const d = new Date(Kit.now()); d.setDate(d.getDate() - 1); return Kit.dayStr(d); };
// Bağlantı: çevrimdışıyken yalnız alıştırma oynanır (kullanıcı, 21 Kasım 2026). Uygulamada Capacitor Network eklentisi varsa o kullanılır.
Kit.net0 = { on: navigator.onLine !== false };
Kit.online = () => Kit.net0.on;
(function () {
  const set = on => { if (on === Kit.net0.on) return; Kit.net0.on = on; document.dispatchEvent(new CustomEvent('kit-baglanti', { detail: on })); };
  window.addEventListener('online', () => set(true)); window.addEventListener('offline', () => set(false));
  const N = Kit.native('Network');
  if (N && N.getStatus) { N.getStatus().then(s => set(!!s.connected), () => {}); if (N.addListener) N.addListener('networkStatusChange', s => set(!!s.connected)); }
})();
// Kayıt imzası: kayıt dosyası elle değiştirilirse fark edilir (kesin koruma değildir; kesin denetim sunucuda olur).
Kit.sign = function (s) {
  const salt = 'gb\u00b7' + Kit.cfg.id + '\u00b77', t = salt + s + salt; let a = 0x811c9dc5, b = 0x6b43a9b5 ^ t.length;
  for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ (c + i), 2246822519); b ^= b >>> 13; }
  return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
};
// Mağaza bağlantısı yokken deneme alımı ve sahte reklam yalnız prototipte (DENEME_ALIM ya da DEV_TOOLS) çalışır; yayında hiçbir şey bedava verilmez.
Kit.trialOK = () => !!(Kit.cfg.DENEME_ALIM || Kit.cfg.DEV_TOOLS);
// Reklam var mı (Ters Tavla v51'den): prototipte deneme reklamı; mağaza sürümünde yalnız STORE.ads içinde gerçek AdMob kimliği varsa. Yoksa kuşak, "Reklamsız" ürünü ve reklam izle düğmeleri gizlenir.
Kit.reklamVar = () => { if (Kit.cfg.NO_ADS) return false; if (Kit.trialOK()) return true; const a = Kit.cfg.STORE && Kit.cfg.STORE.ads, ok = x => !!(x && (x.banner || x.rewarded)); return !!(a && (ok(a.ios) || ok(a.android))); };
// Oyun değişince (yeni oyun, yeni el) bekleyen zamanlayıcılar geçersiz kalır: later() yalnızca aynı kuşakta çalışır.
Kit.gen = 0;
Kit.later = (fn, ms) => { const g = Kit.gen; setTimeout(() => { if (g === Kit.gen) fn(); }, ms); };

// ---------- Kayıt deposu ----------
// Bütün anahtarlar oyunun kimliğiyle başlar (ornek-ilerleme, ornek-oyun...), böylece oyunlar birbirinin kaydına karışmaz.
Kit.store = {
  key: k => Kit.cfg.id + '-' + k,
  get(k, dflt) { try { const v = JSON.parse(localStorage.getItem(this.key(k)) || 'null'); return v == null ? dflt : v; } catch (err) { return dflt; } },
  set(k, v) { try { localStorage.setItem(this.key(k), JSON.stringify(v)); } catch (err) {} },
  del(k) { try { localStorage.removeItem(this.key(k)); } catch (err) {} }
};
Kit.settings = Object.assign({ sound: true, haptic: true, voice: false, lang: null }, Kit.store.get('ayar', {}));
Kit.saveSettings = () => Kit.store.set('ayar', Kit.settings);

// ---------- Ses ----------
// Sesler dosya değil, anında üretilen kısa tonlardır; uygulama boyutunu büyütmez, internetsiz çalışır.
let actx = null;
Kit.audio = function () {
  if (!Kit.settings.sound) return null;
  try {
    if (!actx) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; actx = new AC(); }
    if (actx.state === 'suspended') { const p = actx.resume(); if (p && p.catch) p.catch(() => {}); }
  } catch (err) { return null; }
  return actx;
};
// f0: başlangıç frekansı, f1: bitiş (0 ise sabit), dur: saniye
Kit.tone = function (f0, f1, dur, type, vol, delay) {
  const a = Kit.audio(); if (!a) return;
  try {
    const t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || 'triangle'; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.2, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.03);
  } catch (err) {}
};
// Hazır sesler. Oyun kendi seslerini Kit.SFX'e ekler ya da var olanı değiştirir: Kit.SFX.place = () => Kit.tone(...).
const tone = Kit.tone;
Kit.SFX = {
  place: () => tone(620, 360, 0.09, 'triangle', 0.25),
  opp: () => tone(420, 260, 0.09, 'triangle', 0.15),
  good: () => { tone(523, 0, 0.1, 'triangle', 0.12); tone(784, 0, 0.16, 'triangle', 0.12, 0.09); },
  bonus: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0, 0.24, 'sine', 0.22, i * 0.08)),
  bad: () => tone(170, 110, 0.18, 'sawtooth', 0.1),
  take: () => tone(480, 660, 0.07, 'sine', 0.18),
  pass: () => tone(300, 220, 0.12, 'sine', 0.12),
  tick: () => tone(980, 0, 0.04, 'square', 0.05),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0, 0.3, 'triangle', 0.2, i * 0.11)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, 0, 0.32, 'triangle', 0.17, i * 0.16)),
  round: () => { tone(523, 0, 0.18, 'triangle', 0.16); tone(784, 0, 0.24, 'triangle', 0.16, 0.14); },
  star: () => { tone(1047, 0, 0.12, 'sine', 0.1, 0.1); tone(1319, 0, 0.2, 'sine', 0.1, 0.2); },
  intro: () => { tone(150, 620, 0.6, 'sine', 0.13); [392, 440, 494, 523, 587, 659].forEach((f, i) => tone(f, 0, 0.14, 'triangle', 0.11, 0.12 + i * 0.09)); [523, 659, 784, 1047].forEach(f => tone(f, 0, 0.7, 'triangle', 0.1, 1.15)); },
  coins: () => { for (let i = 0; i < 9; i++) tone(1568 + (i % 4) * 262, 0, 0.09, 'sine', 0.1, 0.45 + i * 0.07); },
  ad: () => { tone(660, 880, 0.12, 'sine', 0.14); tone(880, 1320, 0.16, 'sine', 0.14, 0.13); },
  // Zafer: üç kısa vuruş, uzun majör akor ve üstünde parıltı. Yenilgi: alçak davul, inen minör ezgi.
  fanfare: () => { [0, 0.13, 0.26].forEach(d => tone(523, 0, 0.1, 'square', 0.05, 0.1 + d)); [523, 659, 784, 1047].forEach(f => tone(f, 0, 0.9, 'triangle', 0.1, 0.52)); [1319, 1568, 2093].forEach((f, i) => tone(f, 0, 0.22, 'sine', 0.08, 0.7 + i * 0.11)); },
  doom: () => { tone(110, 38, 0.5, 'sine', 0.3, 0.1); [[392, 0, 0.4], [370, 0.42, 0.4], [311, 0.84, 0.44], [262, 1.3, 1.1]].forEach(n => tone(n[0], 0, n[2], 'sawtooth', 0.05, 0.35 + n[1])); }
};
Kit.sfx = name => { try { Kit.SFX[name](); } catch (err) {} };

// ---------- Titreşim ----------
// Uygulamada Capacitor Haptics eklentisi, tarayıcıda (destekliyorsa) navigator.vibrate. kind: 'tap' | 'big' | 'bad'
Kit.buzz = function (kind) {
  if (!Kit.settings.haptic) return;
  try {
    const H = Kit.native('Haptics');
    if (H) {
      const pr = kind === 'big' ? H.notification({ type: 'SUCCESS' }) : kind === 'bad' ? H.notification({ type: 'ERROR' }) : H.impact({ style: 'LIGHT' });
      if (pr && pr.catch) pr.catch(() => {});
    } else if (navigator.vibrate) navigator.vibrate(kind === 'big' ? [18, 40, 28] : kind === 'bad' ? 45 : 12);
  } catch (err) {}
};

// ---------- Seslendirme ----------
// Cihazın kendi konuşma motoruyla. Uygulama paketi kendi motorunu bağlamak isterse window.KIT_SPEAK(metin, dil, 'win' | 'lose') tanımlar.
let voicePrimed = false;
// Kit.voiceOpt = { rate, pitch, vi, g, files }: oyunun seçtiği anlatıcı sesi. mood: 'win' | 'lose' | 'now' (beklemeden). force: ayardan bağımsız (dinleme).
//   files: { 'söz': 'dosya.mp3' } — sözün kaydı varsa cihazın konuşma motoru yerine kayıt çalınır (her telefonda aynı ses).
//   g: 'm' | 'f' istenen ses cinsi; vi: o cinsin sesleri arasında kaçıncısı. Cihazda birden çok ses varsa her anlatıcı ayrı sesle konuşur.
//   Cihaz motorunda pitch ve rate her seste işlemeyebilir (ör. çevrimiçi Google sesleri); bu yüzden önce cihazın kendi (yerel) sesleri seçilir.
const VOX = { list: [], at: 0, audio: null };
function voxLoad() { try { VOX.list = window.speechSynthesis ? window.speechSynthesis.getVoices() : []; } catch (err) { VOX.list = []; } }
try { if (window.speechSynthesis) { voxLoad(); window.speechSynthesis.addEventListener('voiceschanged', voxLoad); } } catch (err) {}
const FEM = /female|kad[ıi]n|woman|yelda|seda|emel|filiz|zeynep|ay[sş]e|elif|melis|nil\b|x-cfs|x-ama|x-efu|samantha|karen|moira|tessa|serena|anna|amelie|monica|paulina|alice|kyoko|mei|sara|zira|hazel|susan|aria|jenny/i;
const MAL = /\bmale|erkek|\bman\b|tolga|ahmet|cem\b|kerem|emre|x-mfm|x-tmc|daniel|alex|fred|thomas|jorge|diego|luca|yuri|otoya|david|mark|george|guy|ryan/i;
const voxSex = v => (FEM.test(v.name) ? 'f' : MAL.test(v.name) ? 'm' : '');
Kit.voices = () => { if (!VOX.list.length) voxLoad(); return VOX.list.filter(x => x.lang && x.lang.replace('_', '-').toLowerCase().startsWith(I18N.lang)); };
function voxPick(o) {
  const all = Kit.voices(); if (!all.length) return null;
  const local = all.filter(v => v.localService), pool = local.length ? local : all;   // yerel seslerde ton ve hız işler
  const same = o.g ? pool.filter(v => voxSex(v) === o.g) : [], any = o.g ? pool.filter(v => !voxSex(v)) : [];
  const L = same.length ? same : any.length ? any : pool;
  return L[(o.vi || 0) % L.length];
}
Kit.speak = function (text, mood, force) {
  if (!force && (!Kit.settings.sound || !Kit.settings.voice)) return;
  try {
    const lang = I18N.locale.split('-u-')[0], o = Kit.voiceOpt || {};
    if (VOX.audio) { try { VOX.audio.pause(); } catch (err) {} VOX.audio = null; }
    const file = o.files && o.files[text];
    const tts = () => {
      if (typeof window.KIT_SPEAK === 'function') { window.KIT_SPEAK(text, lang, mood, o); return; }
      const S = window.speechSynthesis; if (!S || !window.SpeechSynthesisUtterance) return;
      S.cancel();
      const u = new SpeechSynthesisUtterance(text); u.lang = lang;
      u.rate = Math.max(0.5, Math.min(2, (o.rate || 1.05) * (mood === 'lose' ? 0.92 : 1))); u.pitch = Math.max(0.1, Math.min(2, (o.pitch || 1.2) * (mood === 'lose' ? 0.85 : 1)));
      const v = voxPick(o); if (v) { u.voice = v; u.lang = v.lang; }
      S.speak(u);
    };
    setTimeout(() => {
      if (file) {   // kayıtlı söz: dosya çalınır, açılmazsa konuşma motoruna düşer
        try { if (window.speechSynthesis) window.speechSynthesis.cancel(); } catch (err) {}
        const a = VOX.audio = new Audio(file); a.volume = 1;
        a.play().catch(() => { if (VOX.audio === a) tts(); }); a.onerror = () => { if (VOX.audio === a) tts(); };
      } else { try { tts(); } catch (err) {} }
    }, mood === 'now' || force ? 0 : mood === 'lose' ? 900 : 700);
  } catch (err) {}
};
// Ses motorunu açma. Tarayıcılar kullanıcı dokunmadan ses başlatmaz; iPhone'da (Safari ve uygulama) bunun için dokunuşun
// BİTMESİ (touchend / click) gerekir, pointerdown yetmez. Ayrıca iPhone'un sessiz düğmesi Web Audio'yu susturur: bunu aşmak için
// sesi hiç duyulmayan bir <audio> parçası çalınır, böylece oturum "medya" sayılır (uygulamada ayrıca yerel kodla da ayarlanır).
// Uygulama arka plana alınıp dönünce motor "interrupted" olabilir; her dokunuşta yeniden denenir.
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let sessiz = null;
function sesAc() {
  try {
    Kit.audio();
    if (actx && actx.state !== 'running') { const p = actx.resume(); if (p && p.catch) p.catch(() => {}); }
    if (actx && !sesAc.tamam) {   // sessiz bir tampon çalmak, iOS'ta motoru kesin açar
      const bf = actx.createBuffer(1, 1, 22050), src = actx.createBufferSource(); src.buffer = bf; src.connect(actx.destination); src.start(0); sesAc.tamam = true;
    }
    if (IOS && Kit.settings.sound) {
      if (!sessiz) { sessiz = new Audio('data:audio/wav;base64,UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'); sessiz.loop = true; sessiz.setAttribute('playsinline', ''); sessiz.preload = 'auto'; }
      if (sessiz.paused) { const p = sessiz.play(); if (p && p.catch) p.catch(() => {}); }
    }
  } catch (err) {}
}
['touchend', 'click', 'keydown', 'pointerup'].forEach(ad => document.addEventListener(ad, sesAc, { passive: true, capture: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { sesAc.tamam = false; try { if (actx && actx.state !== 'running') actx.resume().catch(() => {}); } catch (err) {} } });
document.addEventListener('pointerdown', () => {
  Kit.audio();
  if (voicePrimed || !Kit.settings.voice) return; voicePrimed = true;
  try { const S = window.speechSynthesis; if (S && window.SpeechSynthesisUtterance) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; S.speak(u); } } catch (err) {}
}, { passive: true });
