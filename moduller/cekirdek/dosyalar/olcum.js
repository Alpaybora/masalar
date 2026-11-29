'use strict';
// Ölçüm, mağaza puan istemi ve günlük hediye hatırlatması (kullanıcı, 21 Kasım 2026). Sunucu gerektirmez; ortak çekirdek, her oyunda aynen kullanılır.
//
// 1) Ölçüm: Kit.olc(ad, veri). Olaylar cihazda tutulur (son 400 olay ve günlük sayaçlar) ve bir köprü varsa ona da gönderilir:
//    window.KIT_OLC(ad, veri) ya da Capacitor'da @capacitor-firebase/analytics (FirebaseAnalytics.logEvent). Kişisel veri yok: yalnız olay adı ve
//    küçük sayılar (seviye, sonuç, süre, ürün kimliği). Gönderim açık rızayla başlar: ikinci oturumda bir kez sorulur (Kit.settings.olc === true);
//    oyuncu Profil'den istediği an değiştirir. İzin yokken yalnız cihazdaki yerel kayıt tutulur.
//    Ortak depo (masalar 3): tek dosya, iki davranış. Varsayılan açık rızadır; oyunun config.js dosyası OLCUM_RIZA: false derse
//    gönderim baştan açıktır ve oyuncu Profil'den kapatır (rıza penceresi sorulmaz).
//    Konsolda Kit.olc.ozet() son günlerin sayaçlarını, Kit.olc.son(n) son olayları verir.
// 2) Puan istemi: Kit.puan.an(neden). Mağazanın kendi puan penceresini çağırır (window.KIT_REVIEW ya da @capacitor-community/in-app-review).
//    Google Play kuralı: pencereden önce ya da sırasında soru sorulmaz ("Oyunu beğendin mi?" yok), pencere bir düğmeye bağlanmaz.
//    Pencereyi gösterip göstermemeye mağaza karar verir (iOS yılda en çok 3 kez). Biz de seyrek isteriz: en az 6 maç, istekler arası en az
//    21 gün, yılda en çok 3. Yalnız mutlu anlarda: seviye açılınca, kapılı marsla ya da 3+ seriyle maç kazanınca.
//    Profil'deki "Mağazada puan ver" bağlantısı mağaza sayfasını açar (GAMECFG.LISTING); puan penceresini çağırmaz.
// 3) Hatırlatma: günlük hediye hazır olunca akşam 19.00'da tek bildirim (window.KIT_NOTIFY ya da @capacitor/local-notifications).
//    Oyuncuya ilk hediyeyi aldıktan sonra bir kez sorulur; izin verirse kurulur, Profil'den kapatılır. Bildirim yalnız gerçek bir hediye
//    hazırken gider; sahte aciliyet yok.
(function () {
  const C = window.Capacitor, P = (C && C.Plugins) || {}, native = !!(C && C.isNativePlatform && C.isNativePlatform());
  const E = Kit.eco, now = () => (Kit.now ? Kit.now() : Date.now());

  // ---------- 1) Ölçüm ----------
  const LOG = 'olcum', SAY = 'olcsay';
  const RIZA = !(window.GAMECFG && window.GAMECFG.OLCUM_RIZA === false), acik = () => (RIZA ? Kit.settings.olc === true : Kit.settings.olc !== false);
  function olc(ad, veri) {
    try {
      const v = veri || {}, l = Kit.store.get(LOG, []); l.push({ t: Date.now(), a: ad, v: v }); if (l.length > 400) l.splice(0, l.length - 400); Kit.store.set(LOG, l);
      const s = Kit.store.get(SAY, {}), d = Kit.today(); s[d] = s[d] || {}; s[d][ad] = (s[d][ad] || 0) + 1;
      const gun = Object.keys(s).sort(); while (gun.length > 30) delete s[gun.shift()]; Kit.store.set(SAY, s);
      if (!acik()) return;   // açık rıza (yayın hazırlığı, 28 Kasım 2026): oyuncu izin vermeden hiçbir olay cihaz dışına gitmez
      if (typeof window.KIT_OLC === 'function') window.KIT_OLC(ad, v);
      else if (native && P.FirebaseAnalytics) P.FirebaseAnalytics.logEvent({ name: ad, params: v }).catch(() => {});
    } catch (e) { /* ölçüm oyunu hiçbir zaman bozmaz */ }
  }
  olc.son = n => Kit.store.get(LOG, []).slice(-(n || 30));
  // v52 (Ters Tavla): JavaScript hataları. Yerelde 'js_hata' olarak sayılır; Crashlytics varsa ona da gider (yalnız ileti ve dosya:satır, kişisel veri yok).
  // Oturum başına en çok 5 hata gönderilir. Oyuncu ölçümü kapattıysa Crashlytics'e de gitmez.
  let hataN = 0;
  function hata(m, yer, yigin) {
    if (++hataN > 5) return;
    const msg = String(m || 'hata').slice(0, 90);
    olc('js_hata', { m: msg, yer: String(yer || '').slice(-60) });
    if (!acik() || !native || !P.FirebaseCrashlytics) return;
    P.FirebaseCrashlytics.recordException({ message: msg + (yer ? ' @ ' + yer : ''), stacktrace: undefined }).catch(() => {});
  }
  window.addEventListener('error', e => hata(e.message, (e.filename || '').split('/').pop() + ':' + (e.lineno || 0)));
  window.addEventListener('unhandledrejection', e => { const r = e.reason; hata(r && r.message ? r.message : r, r && r.stack ? String(r.stack).split('\n')[1] : ''); });
  // Firebase toplama izni oyuncunun "kullanım verisi" ayarına uyar (Profil). Eklenti yoksa hiçbir şey yapmaz.
  olc.izin = () => { const on = acik(); if (!native) return;
    if (P.FirebaseAnalytics && P.FirebaseAnalytics.setEnabled) P.FirebaseAnalytics.setEnabled({ enabled: on }).catch(() => {});
    if (P.FirebaseCrashlytics && P.FirebaseCrashlytics.setEnabled) P.FirebaseCrashlytics.setEnabled({ enabled: on }).catch(() => {}); };
  olc.izin();
  olc.ozet = () => Kit.store.get(SAY, {});
  Kit.olc = olc;

  // Çekirdek işlevlerine sarmalayıcılar: oyun kodu değişmeden temel olaylar yazılır.
  const sar = (o, k, f) => { const eski = o[k]; if (typeof eski === 'function') o[k] = function () { return f.call(this, eski, arguments); }; };
  sar(E, 'payFee', function (eski, a) { const ok = eski.apply(this, a); if (ok) olc('mac_giris', { ucret: a[0] }); return ok; });
  sar(E, 'credit', function (eski, a) {
    const r = a[0] || {}, w = eski.apply(this, a), G = r.G;
    olc(r.forfeit ? 'mac_birakti' : 'mac_bitti', { k: r.k, sonuc: r.forfeit ? 'birakti' : r.assist && r.won ? 'yardimli' : r.won ? 'kazandi' : r.tie ? 'berabere' : 'kaybetti', puan: r.score, sure: G && G.t0 ? Math.round((Date.now() - G.t0) / 60000) : undefined });
    if (w && w.unlocked) olc('seviye_acildi', { k: w.unlocked });
    if (!r.forfeit && r.won && !r.assist) {
      const kapili = !!(G && G.kapili && G.kapili[0]), seri = E.p.streak >= 3;
      if (w && w.unlocked) Kit.puan.an('seviye'); else if (kapili) Kit.puan.an('kapili'); else if (seri) Kit.puan.an('seri');
    }
    return w;
  });
  sar(E, 'purchase', function (eski, a) { const p = a[0] || {}, done = a[1]; olc('satin_alma_istek', { urun: p.id }); return eski.call(this, p, (ok, deneme) => { olc(ok ? 'satin_alma' : 'satin_alma_vazgecti', { urun: p.id, deneme: deneme ? 1 : 0 }); if (done) done(ok, deneme); }); });
  sar(E, 'spend', function (eski, a) { const ok = eski.apply(this, a); if (a[0]) olc(ok ? 'inci_harcandi' : 'inci_yetmedi', { n: a[0] }); return ok; });
  sar(E, 'claimDaily', function (eski, a) { const g = eski.apply(this, a); if (g) { olc('gunluk_hediye', { gun: E.p.dayN }); hatirlatKur(); setTimeout(() => hatirlatSor(0), 1800); } return g; });
  sar(Kit, 'showAd', function (eski, a) { const cb = a[0]; olc('reklam_istek'); return eski.call(this, function () { olc('reklam_izlendi'); if (cb) cb.apply(this, arguments); }); });
  let sonPencere = '';
  sar(Kit, 'openDlg', function (eski, a) { const k = a[1] || ''; if (k && k !== sonPencere && k !== 'onay') olc('pencere', { ad: k }); sonPencere = k; return eski.apply(this, a); });
  olc('oturum', { dil: Kit.LANG || document.documentElement.lang || '', yerel: native ? 1 : 0, mac: E.p ? E.p.games : 0, seviye: E.p ? E.p.kmax : 0 });
  document.addEventListener('visibilitychange', () => { if (document.hidden) olc('arka_plan'); });

  // ---------- 2) Puan istemi ----------
  const PUAN = 'puan';
  function istemOk() {
    if (!E.p || (E.p.games || 0) < 6) return false;
    const r = Kit.store.get(PUAN, { l: [] }), t = now(), yil = r.l.filter(x => t - x < 365 * 864e5);
    return yil.length < 3 && (!yil.length || t - yil[yil.length - 1] >= 21 * 864e5);
  }
  function cagir() {
    if (typeof window.KIT_REVIEW === 'function') return Promise.resolve(window.KIT_REVIEW());
    if (native && P.InAppReview) return P.InAppReview.requestReview();
    return Promise.reject(new Error('yok'));
  }
  Kit.puan = {
    an(neden) {
      if (!istemOk()) return false;
      const r = Kit.store.get(PUAN, { l: [] }); r.l.push(now()); Kit.store.set(PUAN, r);
      setTimeout(() => cagir().then(() => olc('puan_istemi', { neden: neden }), () => olc('puan_istemi_yok', { neden: neden })), 2500);   // sonuç ekranı görünsün, sonra
      return true;
    },
    url() { const L = window.GAMECFG && GAMECFG.LISTING; if (!L) return ''; const ios = C && C.getPlatform && C.getPlatform() === 'ios'; return (ios ? L.ios : L.android) || L.web || L.android || L.ios || ''; },
    linkHTML() { return Kit.puan.url() ? '<p class="note"><button class="lnk" data-act="puan-ver" type="button">' + tx('Mağazada puan ver') + '</button></p>' : ''; }
  };
  Kit.on('puan-ver', () => { const u = Kit.puan.url(); if (!u) return; olc('puan_bag'); if (native && P.Browser) P.Browser.open({ url: u }); else window.open(u, '_blank', 'noopener'); });

  // ---------- 3) Günlük hediye hatırlatması ----------
  const NID = 7701, SAAT = 19;
  const bil = () => (typeof window.KIT_NOTIFY === 'object' && window.KIT_NOTIFY) || (native && P.LocalNotifications ? {
    izin: () => P.LocalNotifications.requestPermissions().then(r => r && r.display === 'granted'),
    kur: (at, baslik, metin) => P.LocalNotifications.schedule({ notifications: [{ id: NID, title: baslik, body: metin, schedule: { at: at, allowWhileIdle: true } }] }),
    sil: () => P.LocalNotifications.cancel({ notifications: [{ id: NID }] })
  } : null);
  function sonraki() {   // hediye bugün alındıysa yarın 19.00; alınmadıysa bugün 19.00 (geçtiyse yarın)
    const d = new Date(now()); d.setHours(SAAT, 0, 0, 0);
    if (!E.dailyDue() || d.getTime() <= now()) d.setDate(d.getDate() + 1);
    return d;
  }
  function hatirlatKur() {
    const B = bil(); if (!B) return;
    Promise.resolve(B.sil && B.sil()).catch(() => {}).then(() => {
      if (Kit.settings.hatirlat !== true) return;
      const at = sonraki(); Kit.store.set('hatirlat-son', at.getTime());
      return B.kur(at, (window.GAME && GAME.name) || '', tx('Günlük hediyen hazır.'));
    }).catch(() => {});
  }
  let sorT = 0;
  function hatirlatSor(n) {   // açık bir pencere varsa kapanmasını bekler (en çok 5 dakika), sonra bir kez sorar
    const B = bil(); if (!B || Kit.settings.hatirlat !== undefined) return;
    clearTimeout(sorT);
    if (Kit.dlg.kind && Kit.dlg.kind !== 'hediye') { if ((n || 0) < 200) sorT = setTimeout(() => hatirlatSor((n || 0) + 1), 1500); return; }
    Kit.openDlg('<h2 id="dlgT">' + tx('Günlük hediye hatırlatması') + '</h2><p>' + tx('Hediyen hazır olduğunda akşam 19.00\'da tek bir bildirim gönderelim mi? Günde en çok bir kez; istediğin zaman Profil\'den kapatırsın.') + '</p>'
      + '<div class="foot"><button class="btn" data-act="hatirlat" data-val="0" type="button">' + tx('Hayır') + '</button><button class="btn pri" data-act="hatirlat" data-val="1" type="button" data-focus>' + tx('Evet, hatırlat') + '</button></div>', 'hatirlat');
  }
  function hatirlatAyar(ac) {
    const B = bil(); if (!B) return Promise.resolve(false);
    const izin = ac ? Promise.resolve(B.izin ? B.izin() : true).catch(() => false) : Promise.resolve(false);
    return izin.then(ok => { Kit.settings.hatirlat = !!(ac && ok); Kit.saveSettings(); olc('hatirlatma', { acik: Kit.settings.hatirlat ? 1 : 0 }); hatirlatKur(); return Kit.settings.hatirlat; });
  }
  Kit.on('hatirlat', b => { const ac = b.dataset.val === '1'; Kit.closeDlg(); hatirlatAyar(ac).then(on => { if (ac && !on) Kit.toast(tx('Bildirim izni verilmedi. Telefonun ayarlarından açabilirsin.'), 4000); else if (on) Kit.toast(tx('Tamam, hediyen hazır olunca hatırlatırız.'), 3000); }); });
  Kit.hatirlat = {
    var: () => !!bil(),
    html() {
      if (!bil()) return '';
      const on = Kit.settings.hatirlat === true;
      return '<div class="fld"><span id="hatL">' + tx('Günlük hediye hatırlatması') + '</span><div class="seg" role="group" aria-labelledby="hatL"><button type="button" data-act="hatirlat-deg" aria-pressed="' + on + '">' + (on ? tx('Açık') : tx('Kapalı')) + '</button></div></div>';
    },
    kur: hatirlatKur
  };
  Kit.on('hatirlat-deg', () => hatirlatAyar(Kit.settings.hatirlat !== true).then(() => { if (Kit.dlg.kind === 'profil' && Kit.shell) Kit.shell.showProfile(); }));
  // Ölçüm gönderme ayarı (Profil)
  Kit.olc.html = () => '<div class="fld"><span id="olcL">' + tx('Kullanım verisi gönder') + '</span><div class="seg" role="group" aria-labelledby="olcL"><button type="button" data-act="olc-deg" aria-pressed="' + acik() + '">' + (acik() ? tx('Açık') : tx('Kapalı')) + '</button></div></div><p class="note">' + tx('Oyunu geliştirmek için hangi ekranların açıldığını ve maçların nasıl bittiğini adsız olarak sayarız. Kişisel bilgi gönderilmez.') + '</p>';
  Kit.on('olc-deg', () => { Kit.settings.olc = !acik(); Kit.saveSettings(); Kit.olc.izin(); if (Kit.settings.olc) olc('olcum_izni', { acik: 1 }); if (Kit.dlg.kind === 'profil' && Kit.shell) Kit.shell.showProfile(); });
  // Rıza sorusu: ikinci oturumdan itibaren, açık bir pencere ya da süren bir maç yokken bir kez. Cevap verilene kadar (en çok 3 deneme) sorulur.
  const OTURUM = 'oturumN', on = Kit.store.get(OTURUM, 0) + 1; Kit.store.set(OTURUM, on);
  function rizaSor(deneme) {
    if (Kit.settings.olc === true || Kit.settings.olc === false || deneme > 3) return;
    const G = Kit.shell && Kit.shell.G, mesgul = (Kit.dlg && Kit.dlg.kind) || (G && (G.ply | 0) > 0 && window.GAME && !window.GAME.over(G));
    if (mesgul) { setTimeout(() => rizaSor(deneme + 1), 20000); return; }
    Kit.openDlg('<h2 id="dlgT">' + tx('Kullanım verisi gönder') + '</h2><p>' + tx('Oyunu geliştirmek için hangi ekranların açıldığını ve maçların nasıl bittiğini adsız olarak sayarız. Kişisel bilgi gönderilmez.') + '</p><p class="note">' + tx("Profil'den istediğin zaman değiştirebilirsin.") + '</p>'
      + '<div class="foot"><button class="btn" data-act="olc-riza" data-val="0" type="button">' + tx('Hayır') + '</button><button class="btn pri" data-act="olc-riza" data-val="1" type="button" data-focus>' + tx('Gönder') + '</button></div>', 'olcriza', { sticky: true });
  }
  Kit.on('olc-riza', b => { Kit.settings.olc = b.dataset.val === '1'; Kit.saveSettings(); Kit.olc.izin(); if (Kit.settings.olc) olc('olcum_izni', { acik: 1, oturum: on }); Kit.closeDlg(); });
  if (RIZA && on >= 2) setTimeout(() => rizaSor(1), 6000);

  // Açılışta ve uygulamaya dönünce bildirim yeniden kurulur (hediye alındıysa yarına kayar).
  hatirlatKur();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) hatirlatKur(); });
})();
