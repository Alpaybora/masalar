'use strict';
// Oyun Çekirdeği · ortak arayüz parçaları: pencere, onay, bildirim, geçiş sahnesi, reklam alanı, maç sonu gösterisi,
// hamle süresi, paylaşım, Android geri tuşu. Pencere ve sahne Çintemani'den; bildirim, gösteri ve paylaşım Oyun2'den alındı.
(function () {
  const $ = Kit.$, ov = $('#ov'), sheet = $('#sheet'), cineEl = $('#cine'), toastEl = $('#toast');

  // ---------- Duraklama ----------
  // Pencere ya da sahne açıkken süre işlemez. Kapanınca Kit.onResume'a kayıtlı işlevler geçen süreyle çağrılır
  // (ör. Çintemani'nin hafıza pazarı: taşların açık kalma süresi pencere boyunca durur).
  Kit.onResume = [];
  let pauseAt = 0;
  const pauseStart = () => { if (!pauseAt) pauseAt = performance.now(); };
  const pauseEnd = () => { if (!pauseAt || !ov.hidden || Kit.cineOn) return; const d = performance.now() - pauseAt; pauseAt = 0; Kit.timer.last = performance.now(); Kit.onResume.forEach(f => f(d)); };
  Kit.paused = () => !ov.hidden || Kit.cineOn || document.hidden;

  // ---------- Pencere ----------
  // Tek bir pencere vardır; içeriği HTML olarak verilir. Düğmeler data-act="ad" taşır, tıklanınca Kit.act'e kayıtlı işlev çalışır:
  //   Kit.on('basla', btn => ...). data-val düğmenin değeridir. kind: pencerenin adı; sticky ise dışına dokununca kapanmaz.
  const acts = {};
  Kit.act = (name, b) => { const f = acts[name]; if (f) f(b || { dataset: {} }); };   // bir eylemi koddan yeniden çalıştırır (ödeme sonrası yarım kalan alışveriş)
  Kit.on = (name, fn) => { if (acts[name] && Kit.cfg.DEV_TOOLS) console.error('Kit.on: "' + name + '" adı iki kez kullanıldı; ikincisi ilkini ezer.'); acts[name] = fn; };
  Kit.dlg = { kind: null, sticky: false, back: null };
  Kit.openDlg = function (html, kind, opts) {
    pauseStart();
    sheet.innerHTML = html; ov.hidden = false; sheet.scrollTop = 0;
    Kit.dlg.kind = kind; Kit.dlg.sticky = !!(opts && opts.sticky); Kit.dlg.back = (opts && opts.back) || null;
    const b = sheet.querySelector('[data-focus]'); if (b) b.focus({ preventScroll: true });
  };
  Kit.closeDlg = function () { ov.hidden = true; Kit.dlg.kind = null; Kit.dlg.back = null; pauseEnd(); };
  // Geri: pencerenin bir "önceki"si varsa oraya döner (ör. oyun bittiyse sonuç penceresi), yoksa kapanır.
  Kit.backDlg = function () { const b = Kit.dlg.back; if (b) b(); else Kit.closeDlg(); };
  sheet.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    const f = acts[b.dataset.act]; if (f) f(b, e);
  });
  sheet.addEventListener('change', e => { const a = e.target.dataset && e.target.dataset.change; if (a && acts[a]) acts[a](e.target, e); });
  ov.addEventListener('click', e => { if (e.target === ov && !Kit.dlg.sticky) Kit.backDlg(); });
  Kit.on('kapat', () => Kit.backDlg());
  // Seçenek şeridi: opts = [[değer, etiket, kapalı mı]...]. Tıklanınca Kit.on(act) işlevi çağrılır; b.dataset.val seçilen değerdir.
  Kit.seg = function (act, label, opts, cur) {
    return '<div class="fld"><span id="' + act + 'L">' + label + '</span><div class="seg" role="group" aria-labelledby="' + act + 'L">' + opts.map(o =>
      '<button type="button" id="' + act + '-' + o[0] + '" data-act="' + act + '" data-val="' + o[0] + '" aria-pressed="' + (String(cur) === String(o[0])) + '"' + (o[2] ? ' disabled' : '') + '>' + o[1] + '</button>').join('') + '</div></div>';
  };
  // Onay penceresi. cb(true | false)
  let confirmCb = null;
  Kit.confirm = function (title, text, okLabel, cb, noLabel) {
    confirmCb = cb;
    Kit.openDlg('<h2 id="dlgT">' + title + '</h2><p>' + text + '</p><div class="foot"><button class="btn" data-act="onay" data-val="0" type="button">' + (noLabel || tx('Vazgeç'))
      + '</button><button class="btn pri" data-act="onay" data-val="1" type="button" data-focus>' + okLabel + '</button></div>', 'onay', { sticky: true });
  };
  Kit.on('onay', b => { const cb = confirmCb; confirmCb = null; Kit.closeDlg(); if (cb) cb(b.dataset.val === '1'); });

  // ---------- Bildirim ----------
  let toastT = 0;
  Kit.toast = function (text, ms, html) {
    if (html) toastEl.innerHTML = text; else toastEl.textContent = text;
    toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { toastEl.hidden = true; }, ms || 3200);
  };

  // ---------- Geçiş sahnesi ----------
  // Tam ekran; dokununca geçilir. lock: geçilemez (reklam). Sahne sürerken süre işlemez, rakip beklemede kalır.
  Kit.cineOn = false; let cineT = 0, cineEnd = null;
  Kit.cine = function (html, cls, ms, cb, lock) {
    if (cineEnd) cineEnd(true);
    const t0 = performance.now(); Kit.cineOn = true; pauseStart();
    cineEl.className = 'cine ' + cls; cineEl.innerHTML = html + (lock ? '' : '<span class="cskip">' + tx('Geçmek için dokun') + '</span>'); cineEl.hidden = false;
    cineEnd = quiet => {
      clearTimeout(cineT); cineEnd = null; Kit.cineOn = false; cineEl.onclick = null; pauseEnd();
      cineEl.classList.add('out'); setTimeout(() => { if (!Kit.cineOn) { cineEl.hidden = true; cineEl.innerHTML = ''; } }, 240);
      if (!quiet && cb) cb();
    };
    cineT = setTimeout(() => cineEnd && cineEnd(), Kit.calm() ? Math.min(ms, 1400) : ms);
    cineEl.onclick = lock ? null : () => { if (cineEnd && performance.now() - t0 > 350) cineEnd(); };
  };
  Kit.skipCine = () => { if (Kit.cineOn && cineEl.onclick) cineEl.onclick(); };
  // Ödüllü reklam. Prototipte gerçek reklam yok: yerinde geri sayan bir alan durur.
  // Uygulamada window.KIT_ADS = { rewarded() -> Promise<bool> } tanımlanırsa o kullanılır.
  Kit.showAd = function (cb) {
    const A = window.KIT_ADS;
    if (A && A.rewarded) { A.rewarded().then(ok => { if (ok) { Kit.sfx('ad'); cb(); } }, () => {}); return; }
    if (!Kit.trialOK() || !Kit.online()) { Kit.toast(tx('Şu an gösterilecek reklam yok.'), 3500); return; }   // yayında reklam ağı yoksa ödül verilmez
    const secs = Kit.eco.cfg.ads.secs; let n = secs;
    Kit.cine('<div class="adbox"><small>' + tx('REKLAM ALANI') + '</small>' + tx('<b>Prototip: burada ödüllü reklam oynar</b>')
      + '<div class="adbar"><i style="animation-duration:' + secs + 's"></i></div><span id="adN">' + n + '</span></div>', 'ad', secs * 1000 + 100, () => { clearInterval(iv); Kit.sfx('ad'); cb(); }, true);
    const iv = setInterval(() => { n--; const e = document.getElementById('adN'); if (e && n >= 0) e.textContent = n; if (n <= 0) clearInterval(iv); }, 1000);
  };

  // ---------- Maç sonu gösterisi ----------
  // kind: 'win' | 'big' (seviye atlama, yeni rütbe) | 'lose'. Konfeti, büyük yazı, ezgi ve (açıksa) seslendirme.
  let showT = 0, confRun = 0;
  function confetti(cv, n) {
    const W = cv.width = window.innerWidth, H = cv.height = window.innerHeight, c = cv.getContext('2d'); if (!c) return;
    const css = getComputedStyle(document.documentElement), cols = ['--gold', '--accent', '--p1', '--p2'].map(v => css.getPropertyValue(v).trim() || '#fff').concat('#ffffff'), ps = [];
    for (let i = 0; i < n; i++) ps.push({ x: W / 2 + (Math.random() - 0.5) * W * 0.5, y: H * 0.42, vx: (Math.random() - 0.5) * 11, vy: -(5 + Math.random() * 11),
      w: 5 + Math.random() * 6, h: 8 + Math.random() * 8, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.5, c: cols[i % cols.length] });
    const id = ++confRun, t0 = performance.now();
    (function frame(t) {
      if (id !== confRun) return;
      const age = t - t0; c.clearRect(0, 0, W, H); if (age > 2800) return;
      for (const p of ps) {
        p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        c.save(); c.translate(p.x, p.y); c.rotate(p.r); c.globalAlpha = Math.max(0, 1 - Math.max(0, age - 2000) / 800);
        c.fillStyle = p.c; c.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 1.7)) + 1); c.restore();
      }
      requestAnimationFrame(frame);
    })(t0);
  }
  Kit.finale = function (kind, text, say) {
    const lose = kind === 'lose', t = text || (lose ? tx('Bu kez olmadı. ') : tx('Kazandın! ')).trim();
    Kit.sfx(lose ? 'doom' : 'fanfare'); if (kind === 'big') Kit.sfx('coins'); Kit.buzz(lose ? 'bad' : 'big');
    let box = $('#finale');
    if (!box) { box = document.createElement('div'); box.id = 'finale'; box.setAttribute('aria-hidden', 'true'); box.append(document.createElement('canvas'), document.createElement('b')); document.body.appendChild(box); }
    // Yazı oyun sahnesine ortalanır (28 Kasım 2026: dikey telefonda tahta üstte olduğundan ekrana ortalanan yazı tahtanın ortasının altına düşüyordu).
    const st = document.getElementById('stage'), sr = st && st.getBoundingClientRect();
    box.style.cssText = sr && sr.width > 80 && sr.height > 80 ? 'inset:auto;left:' + sr.left + 'px;top:' + sr.top + 'px;width:' + sr.width + 'px;height:' + sr.height + 'px' : '';
    clearTimeout(showT); box.className = 'finale ' + kind; box.hidden = false; box.querySelector('b').textContent = t;
    void box.offsetWidth; box.classList.add('go');
    if (!lose && !Kit.calm()) confetti(box.querySelector('canvas'), kind === 'big' ? 190 : 120); else confRun++;
    showT = setTimeout(() => { box.hidden = true; box.className = 'finale'; }, lose ? 2600 : 3000);
    Kit.speak(say || (lose ? t : tx('Tebrikler!') + ' ' + t), lose ? 'lose' : 'win');
  };

  // ---------- Hamle süresi ----------
  // Kit.timer.start(anahtar, ms): anahtar değişmedikçe süre baştan başlamaz (aynı turda yeniden çizim süreyi yenilemez).
  // Süre biterse Kit.timer.onEnd(), her adımda Kit.timer.onTick(dt) çağrılır. Son 5 saniyede tık sesi gelir.
  const T = Kit.timer = { key: null, left: 0, total: 0, last: 0, onEnd: null, onTick: null, onSecond: null };
  const timerEl = $('#timer'), tbar = $('#tbar'), tnum = $('#tnum');
  T.paint = function () {
    const on = T.key != null;
    timerEl.classList.toggle('on', on); timerEl.classList.toggle('low', on && T.left <= 5000);
    tbar.style.transform = 'scaleX(' + (on ? Math.min(1, Math.max(0, T.left / T.total)).toFixed(3) : 0) + ')';
    tnum.textContent = on ? Math.ceil(T.left / 1000) : '';
  };
  T.start = function (key, ms, left) { if (key !== T.key) { T.key = key; T.total = ms; T.left = left != null ? left : ms; T.last = performance.now(); T.used = 0; } T.paint(); };
  // Bekleme payı (açık kapatma, 21 Kasım 2026): süreli turda pencere açmak ya da uygulamadan çıkmak süreyi sınırsız durdurmaz.
  // Turda toplam 10 saniye bekleme payı vardır; sonrası süreden düşer. Uygulamadan dönünce en az 3 saniye kalır.
  // Oyunun kendi açtığı pencereler (hediye seçimi, yardım) ve geçiş sahneleri süreyi durdurur.
  T.grace = 10000; T.used = 0; T.free = ['hediye-dene', 'yardim', 'sonuc', 'teklif', 'teklif-iptal'];
  T.away = function (ms) {
    if (T.key == null || !(ms > 0)) return; const use = Math.min(Math.max(0, T.grace - T.used), ms); T.used += use;
    const left = T.left - (ms - use); T.left = left < 3000 ? Math.min(T.left, 3000) : left; T.paint();
  };
  let hidAt = 0;
  document.addEventListener('visibilitychange', () => { if (document.hidden) hidAt = Date.now(); else if (hidAt) { const ms = Date.now() - hidAt; hidAt = 0; T.away(ms); T.last = performance.now(); } });
  T.stop = function () { T.key = null; T.paint(); };
  T.add = function (ms) { if (T.key != null) { T.left = Math.min(T.total + ms, T.left + ms); T.total = Math.max(T.total, T.left); T.paint(); } };
  setInterval(() => {
    const now = performance.now(), dt = Math.min(now - T.last, 1000); T.last = now;
    if (T.key == null) return;
    if (Kit.cineOn || document.hidden) return;
    if (!ov.hidden) { if (T.free.indexOf(Kit.dlg.kind) >= 0) return; if (T.used < T.grace) { T.used += dt; return; } }
    const before = Math.ceil(T.left / 1000);
    T.left -= dt; if (T.onTick) T.onTick(dt);
    const sec = Math.ceil(T.left / 1000) < before;
    if (T.left > 0) { if (sec && T.left <= 5000) Kit.sfx('tick'); T.paint(); if (sec && T.onSecond) T.onSecond(); return; }
    T.left = 0; T.key = null; T.paint(); if (T.onEnd) T.onEnd();
  }, 200);

  // ---------- Paylaşım ----------
  // Uygulamada Capacitor Share eklentisi ya da cihazın paylaşım penceresi; yoksa metin kutusu ve Kopyala düğmesi.
  Kit.share = function (text) {
    const S = Kit.native('Share');
    if (S && S.share) { S.share({ text }).catch(() => {}); return; }
    // Cihazın paylaşım penceresi açılamazsa (ör. gömülü önizleme) metin kutusuna düşülür.
    if (navigator.share) { navigator.share({ text }).catch(err => { if (!err || err.name !== 'AbortError') copyBox(text); }); return; }
    copyBox(text);
  };
  function copyBox(text) {
    const back = Kit.dlg.back;
    Kit.openDlg('<h2 id="dlgT">' + tx('Paylaş') + '</h2><label class="note" for="shareBox">' + tx('Metni kopyala, istediğin sohbete ya da paylaşıma yapıştır.') + '</label><textarea id="shareBox" class="sharebox" rows="4" readonly>'
      + Kit.esc(text) + '</textarea><div class="foot"><button class="btn" data-act="kapat" type="button">' + tx('Kapat') + '</button><button class="btn pri" data-act="kopyala" type="button" data-focus>' + tx('Kopyala') + '</button></div>', 'paylas', { back });
  };
  Kit.on('kopyala', () => {
    const box = $('#shareBox'), manual = () => { box.focus(); box.select(); Kit.toast(tx('Metin seçildi. Kopyalayıp istediğin yere yapıştır.')); };
    try { navigator.clipboard.writeText(box.value).then(() => Kit.toast(tx('Kopyalandı. İstediğin yere yapıştır.')), manual); } catch (err) { manual(); }
  });

  // ---------- Üst şerit, geri tuşu, Esc ----------
  // Uzun dillerde üst şerit sığmazsa oyunun adı gizlenir, amblem kalır; kese hiçbir zaman kesilmez.
  Kit.fitTop = function () { const top = $('.top'); if (!top) return; const L = ['tight', 't-ico', 't-mark', 't-gift', 't-shop', 'tighter']; top.classList.remove(...L); for (const c of L) { if (top.scrollWidth <= top.clientWidth + 1) break; top.classList.add(c); } };   // sığmazsa sırayla: oyun adı, bağlantı adları, amblem, Hediye ve Mağaza yazısı gizlenir, aralıklar küçülür, en son aralıklar küçülür
  window.addEventListener('resize', Kit.fitTop);
  // Geri: sahneyi geçer, pencereyi kapatır, oyunun kendi geri işlemini (seçimi bırak) dener, o da yoksa uygulamayı arka plana alır.
  Kit.onBack = null;
  function goBack(minimize) {
    if (Kit.cineOn) { Kit.skipCine(); return; }
    if (!ov.hidden) { if (!Kit.dlg.sticky) Kit.backDlg(); return; }
    if (Kit.onBack && Kit.onBack()) return;
    if (minimize) minimize();
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') goBack(null); });
  // Ekran yönü: 'oto' (telefon dönünce döner), 'dik', 'yatay'. Uygulamada ekran ScreenOrientation ile kilitlenir;
  // tarayıcıda kilit çoğu zaman yoktur, o zaman oyun tahtanın yönünü seçime göre çizer (Kit.yon.zorla()).
  Kit.yon = {
    get: () => ['dik', 'yatay'].indexOf(Kit.settings.yon) >= 0 ? Kit.settings.yon : 'oto',
    zorla() { const y = Kit.yon.get(); return y === 'oto' ? null : y; },
    uygula() {
      const y = Kit.yon.get(), SO = Kit.native('ScreenOrientation');
      try {
        if (SO) { (y === 'oto' ? SO.unlock() : SO.lock({ orientation: y === 'dik' ? 'portrait' : 'landscape' })).catch(() => {}); }
        else if (screen.orientation && screen.orientation.lock) { if (y === 'oto') screen.orientation.unlock(); else screen.orientation.lock(y === 'dik' ? 'portrait' : 'landscape').catch(() => {}); }
      } catch (err) {}
      window.dispatchEvent(new Event('kityon'));
    },
    html: () => Kit.seg('yon', tx('Ekran yönü'), [['oto', tx('Otomatik')], ['dik', tx('Dikey')], ['yatay', tx('Yatay')]], Kit.yon.get())
  };
  Kit.on('yon', b => { Kit.settings.yon = b.dataset.val; Kit.saveSettings(); Kit.yon.uygula(); b.closest('.seg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); });
  Kit.yon.uygula();
  (function () {
    const A = Kit.native('App'); if (!A || !A.addListener) return;
    try { A.addListener('backButton', () => goBack(() => { if (A.minimizeApp) A.minimizeApp(); })); } catch (err) {}
  })();

  // ---------- Tam ekran (ortak çekirdek) ----------
  // İki katman: sayfa içi (body.tamekran: üst şerit ve reklam kuşağı gizlenir, sütun sınırı kalkar; her yerde çalışır) ve
  // gerçek tam ekran (uygulamada durum çubuğu gizlenir, tarayıcıda Fullscreen API; izin yoksa sessizce atlanır). Tercih Kit.settings.tam içinde saklanır.
  Kit.full = {
    on: () => !!Kit.settings.tam,
    uygula() {
      const on = this.on(); document.body.classList.toggle('tamekran', on);
      try { const SB = Kit.native && Kit.native('StatusBar'); if (SB) { if (on && SB.hide) SB.hide(); else if (!on && SB.show) SB.show(); } } catch (e) {}
      try {
        const d = document, el = d.documentElement;
        if (on && !d.fullscreenElement && el.requestFullscreen) { const p = el.requestFullscreen({ navigationUI: 'hide' }); if (p && p.catch) p.catch(() => {}); }
        else if (!on && d.fullscreenElement && d.exitFullscreen) { const p = d.exitFullscreen(); if (p && p.catch) p.catch(() => {}); }
      } catch (e) {}
      window.dispatchEvent(new Event('kittam'));
    },
    toggle() { Kit.settings.tam = !this.on(); Kit.saveSettings(); this.uygula(); return this.on(); }
  };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && Kit.settings.tam && Kit.full.__giris) { Kit.settings.tam = false; Kit.saveSettings(); Kit.full.uygula(); } });   // Esc ile çıkılırsa sayfa içi katman da kapanır
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Kit.full.on()) { try { const SB = Kit.native && Kit.native('StatusBar'); if (SB && SB.hide) SB.hide(); } catch (e) {} } });
  Kit.full.uygula(); Kit.full.__giris = true;
})();
