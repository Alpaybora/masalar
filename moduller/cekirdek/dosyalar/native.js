'use strict';
// Mağaza sürümü köprüsü: gerçek ödeme (App Store, Google Play), reklam (AdMob) ve izin ekranları.
// Yalnızca Capacitor uygulamasında ve config.js içinde STORE doldurulmuşsa çalışır; tarayıcıda ve prototipte hiçbir şey yapmaz (deneme modu sürer).
// Gereken eklentiler: @capacitor-community/admob (8.x) ve cordova-plugin-purchase (13.x). Kurulum adımları: YAYIN-KURULUMU.md.
// NOT: Bu dosya gerçek cihazda sınanmadı; eklentilerin belgelerindeki arayüze göre yazıldı. İlk derlemede test reklamları ve deneme alımlarıyla doğrulanmalıdır.
// Uygulamada ekran görüntüsünü kaydetme ve paylaşma (STORE gerekmez): @capacitor/filesystem + @capacitor/share.
// Resim uygulamanın önbelleğine yazılır, telefonun paylaşım penceresi açılır (Galeriye kaydet, WhatsApp...).
(function () {
  const C = window.Capacitor; if (!C || !C.isNativePlatform || !C.isNativePlatform() || window.KIT_SAVEIMG) return;
  const P = C.Plugins || {}; if (!P.Filesystem || !P.Share) return;
  window.KIT_SAVEIMG = function (dataUrl, ad) {
    const data = String(dataUrl).split(',')[1] || '';
    return P.Filesystem.writeFile({ path: ad || 'gulbaha.png', data: data, directory: 'CACHE' })
      .then(r => P.Share.share({ title: (window.GAME && GAME.name) || '', files: [r.uri] }));
  };
})();
(function () {
  const C = window.Capacitor, cfg = window.GAMECFG && GAMECFG.STORE;
  if (!C || !C.isNativePlatform || !C.isNativePlatform() || !cfg) return;
  const ios = C.getPlatform() === 'ios', AdMob = (C.Plugins || {}).AdMob, ids = (cfg.ads || {})[ios ? 'ios' : 'android'] || {};
  const log = (...a) => { if (cfg.test) console.log('[magaza]', ...a); };

  // ---------- Ödeme ----------
  // Çekirdekteki ürün kimliği (tam, reklamsiz, inci60...) -> mağazadaki ürün kimliği eşlemesi config.js içindedir.
  const pending = {}; let store = null, plat = null;
  const coreOf = sid => Object.keys(cfg.products || {}).find(k => cfg.products[k] === sid);
  function initStore() {
    const P = window.CdvPurchase; if (!P || typeof Kit === 'undefined' || !Kit.eco || !Kit.eco.cfg) { setTimeout(initStore, 400); return; }
    store = P.store; plat = ios ? P.Platform.APPLE_APPSTORE : P.Platform.GOOGLE_PLAY;
    const list = Kit.eco.cfg.products.filter(p => cfg.products && cfg.products[p.id]);
    store.register(list.map(p => ({ id: cfg.products[p.id], platform: plat, type: p.sub ? P.ProductType.PAID_SUBSCRIPTION : p.inci || p.cons ? P.ProductType.CONSUMABLE : P.ProductType.NON_CONSUMABLE })));
    store.when()
      .productUpdated(sp => { const p = list.find(x => cfg.products[x.id] === sp.id); if (p && sp.pricing && sp.pricing.price) p.price = sp.pricing.price; })   // mağazadaki gerçek, yerel fiyat
      .approved(t => t.verify())
      .verified(r => r.finish())
      .finished(t => (t.products || []).forEach(x => {
        const f = pending[x.id], core = coreOf(x.id), p = list.find(q => q.id === core);
        if (f) { delete pending[x.id]; f(true); }
        else if (p && !p.inci && !p.cons) { Kit.eco.grant(p); Kit.shell.render(); }   // başka cihazda alınmış ya da yarım kalmış kalıcı ürün
      }));
    store.error(e => log('ödeme hatası', e && e.message));
    // Abonelik (p.sub): her açılışta ve makbuz güncellendiğinde mağazaya sorulur; sürüyorsa uzatılır, bitmişse düşürülür.
    // NOT: bu bölüm de sınanmadı. Sunucu tarafında makbuz doğrulaması olmadan abonelik cihazda kandırılabilir.
    // Birden çok süre (1, 6, 12 ay) tek üyeliktir: biri sürüyorsa üyelik uzatılır, hiçbiri sürmüyorsa düşürülür.
    const syncSubs = () => { const subs = list.filter(p => p.sub), on = subs.find(p => store.owned(cfg.products[p.id])); if (on) Kit.eco.grant(on); else if (subs.length && Kit.eco.revoke) Kit.eco.revoke(subs[0]); };
    store.when().receiptsReady(syncSubs).receiptUpdated(syncSubs);
    store.initialize([plat]).then(() => log('mağaza hazır'));
  }
  window.KIT_BILLING = {
    purchase(pr) {
      return new Promise(done => {
        const sid = cfg.products && cfg.products[pr.id], sp = store && sid && store.get(sid, plat), offer = sp && sp.getOffer();
        if (!offer) { Kit.toast(tx('Mağazaya ulaşılamadı. Biraz sonra tekrar dene.'), 4000); done(false); return; }
        pending[sid] = done;
        Promise.resolve(offer.order()).then(e => { if (e && e.isError) { delete pending[sid]; done(false); } }, () => { delete pending[sid]; done(false); });
      });
    },
    restore() {
      if (!store) return Promise.resolve([]);
      return Promise.resolve(store.restorePurchases()).then(() => Object.keys(cfg.products || {}).filter(k => store.owned(cfg.products[k])));
    }
  };

  // ---------- Reklam ve izinler ----------
  let adsOk = false, bannerOn = false;
  const band = () => document.getElementById('adband');
  function banner() {
    const b = band(), want = adsOk && !!ids.banner && b && !b.hidden;
    if (want && !bannerOn) { bannerOn = true; AdMob.showBanner({ adId: ids.banner, adSize: 'ADAPTIVE_BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: !!cfg.test }).catch(e => { bannerOn = false; log('kuşak', e); }); }
    else if (!want && bannerOn) { bannerOn = false; AdMob.removeBanner().catch(() => {}); }
  }
  async function initAds() {
    if (!AdMob || !(ids.banner || ids.rewarded)) return;   // kimlik yoksa AdMob hiç başlamaz: iOS izleme izni ve rıza penceresi açılmaz
    try {
      await AdMob.initialize({ initializeForTesting: !!cfg.test });
      // iOS: izleme izni (App Tracking Transparency). Reddedilirse reklamlar kişiselleştirilmeden gösterilir.
      if (ios) { const t = await AdMob.trackingAuthorizationStatus(); if (t && t.status === 'notDetermined') await AdMob.requestTrackingAuthorization(); }
      // Avrupa ve benzeri bölgeler: Google'ın rıza ekranı (UMP). Rıza alınmadan reklam istenmez.
      let info = await AdMob.requestConsentInfo();
      if (info && info.isConsentFormAvailable && info.status === 'REQUIRED') info = await AdMob.showConsentForm();
      adsOk = !info || info.canRequestAds !== false;
      window.KIT_ADS.privacy = info && info.privacyOptionsRequirementStatus === 'REQUIRED' ? () => AdMob.showPrivacyOptionsForm() : null;
    } catch (e) { log('reklam başlatılamadı', e); return; }
    // Alt kuşak: sayfadaki yer tutucu boşluğu ayırır, reklamın kendisi yerel katmanda onun üstüne oturur.
    const b = band();
    if (b) {
      b.classList.add('live');
      AdMob.addListener('bannerAdSizeChanged', s => { if (s && s.height) b.style.height = s.height + 'px'; });
      new MutationObserver(banner).observe(b, { attributes: true, attributeFilter: ['hidden'] });   // "reklamsız" alınınca kuşak kalkar
    }
    banner();
  }
  window.KIT_ADS = {
    privacy: null,
    // Ödüllü reklam: sonuna kadar izlenirse true döner.
    rewarded() {
      if (!adsOk || !ids.rewarded || !AdMob) return Promise.resolve(false);
      return AdMob.prepareRewardVideoAd({ adId: ids.rewarded, isTesting: !!cfg.test }).then(() => AdMob.showRewardVideoAd()).then(r => !!r, e => { log('ödüllü reklam', e); return false; });
    },
    // Geçiş reklamı (Bizingo, ortak çekirdek §8): STORE.ads.<platform>.interstitial kimliği girilmişse gösterilir; yoksa hiçbir şey olmaz.
    interstitial() {
      if (!adsOk || !ids.interstitial || !AdMob) return Promise.resolve(false);
      return AdMob.prepareInterstitial({ adId: ids.interstitial, isTesting: !!cfg.test }).then(() => AdMob.showInterstitial()).then(() => true, e => { log('geçiş reklamı', e); return false; });
    }
  };
  document.addEventListener('deviceready', initStore, false);
  if (document.readyState === 'complete') initAds(); else window.addEventListener('load', initAds);
})();
// Tintema belgesindeki bağlantı adları (CINTEMANI_ADS, CINTEMANI_BILLING, CINTEMANI_TRACK) bu çekirdeğin adlarına (KIT_*) bağlanır; iki ad aynı nesneyi gösterir.
['ADS', 'BILLING', 'TRACK'].forEach(k => { try { Object.defineProperty(window, 'CINTEMANI_' + k, { get: () => window['KIT_' + k], configurable: true }); } catch (e) {} });
