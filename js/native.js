'use strict';
// Uygulama paketindeki gerçek servislerin bağlandığı yer: ölçüm, ödüllü reklam, mağaza ödemesi.
// Her bölüm yalnızca eklentisi kurulu VE config.js içindeki kimliği doluysa devreye girer; aksi halde hiçbir şey yapmaz,
// oyun prototipteki gibi çalışır (reklam yer tutucusu, "Yakında" düğmeleri, yalnız telefonda sayılan ölçüm).
//
// DURUM (18 Kasım 2026): Bu dosya eklentilerin belgelerine bakılarak yazıldı ve sahte eklentilerle sınandı.
// Gerçek hesaplar olmadığı için gerçek eklentilerle hiç çalıştırılmadı; ilk kurulumda her bölüm cihazda denenmelidir.
//
// Kurulum (her biri ayrı; istediğin kadarını kur):
//   Ölçüm : npm i @capacitor-firebase/analytics   + Firebase projesi (GoogleService-Info.plist, google-services.json)
//   Reklam: npm i @capacitor-community/admob      + AdMob uygulaması ve ödüllü reklam birimi; kimlikler config.js'e
//   Ödeme : npm i @revenuecat/purchases-capacitor + RevenueCat hesabı; mağazalarda beş ürün; anahtarlar config.js'e
//   sonra : npx cap sync
(function () {
  const CFG = window.CINTEMANI || {}, Cap = window.Capacitor, P = (Cap && Cap.Plugins) || {};
  const ios = !!(Cap && Cap.getPlatform && Cap.getPlatform() === 'ios');
  const pick = (a, b) => (ios ? a : b) || '';

  // ---------- Tam ekran: durum çubuğu (@capacitor/status-bar, kurulu) ----------
  // Oyuncu tam ekranı açınca saat ve pil çubuğu gizlenir; kapatınca geri gelir. Android'de gezinme çubuğu sistemde kalır.
  window.CINTEMANI_NATIVE = window.CINTEMANI_NATIVE || {};
  if (P.StatusBar) window.CINTEMANI_NATIVE.statusBar = function (show) { try { const r = show ? P.StatusBar.show() : P.StatusBar.hide(); if (r && r.catch) r.catch(() => {}); } catch (err) {} };

  // ---------- Ölçüm: Firebase Analytics ----------
  // Olaylar yalnızca oyuncu onay verdiyse gönderilir (onayı app.js sorar ve CINTEMANI_TRACK_ENABLE ile bildirir).
  if (P.FirebaseAnalytics && CFG.ANALYTICS) {
    const FA = P.FirebaseAnalytics;
    window.CINTEMANI_TRACK = function (ev, d) {
      const params = {}; for (const k in (d || {})) params[k] = String(d[k]).slice(0, 90);
      try { const r = FA.logEvent({ name: String(ev).slice(0, 40), params }); if (r && r.catch) r.catch(() => {}); } catch (err) {}
    };
    window.CINTEMANI_TRACK_ENABLE = function (on) { try { const r = FA.setEnabled({ enabled: !!on }); if (r && r.catch) r.catch(() => {}); } catch (err) {} };
  }

  // ---------- Ödüllü reklam: AdMob ----------
  // rewarded() reklam sonuna kadar izlenirse true, erken kapatılır ya da yüklenemezse false döndürür.
  const adId = pick(CFG.ADMOB_REWARDED_IOS, CFG.ADMOB_REWARDED_ANDROID);
  if (P.AdMob && adId) {
    const AM = P.AdMob; let ready = null;
    const init = () => ready || (ready = Promise.resolve(AM.initialize({ initializeForTesting: !!CFG.ADS_TESTING })).catch(() => {}));
    window.CINTEMANI_ADS = {
      rewarded() {
        return init().then(() => new Promise(resolve => {
          let got = false, done = false; const subs = [];
          const end = ok => { if (done) return; done = true; subs.forEach(s => Promise.resolve(s).then(h => h && h.remove && h.remove()).catch(() => {})); resolve(ok); };
          subs.push(AM.addListener('onRewardedVideoAdReward', () => { got = true; }));
          subs.push(AM.addListener('onRewardedVideoAdDismissed', () => end(got)));
          subs.push(AM.addListener('onRewardedVideoAdFailedToLoad', () => end(false)));
          subs.push(AM.addListener('onRewardedVideoAdFailedToShow', () => end(false)));
          Promise.resolve(AM.prepareRewardVideoAd({ adId, isTesting: !!CFG.ADS_TESTING })).then(() => AM.showRewardVideoAd()).catch(() => end(false));
          setTimeout(() => end(got), 90000);   // güvenlik: hiçbir olay gelmezse oyun kilitli kalmasın
        }));
      }
    };
  }

  // ---------- Mağaza ödemesi: RevenueCat ----------
  // Ürün kimlikleri: config.js'teki PRODUCT_PREFIX + oyundaki kimlik (inci60, akce5000, reklamsiz, istakalar, koleksiyon; abonelik: kulup1, kulup6, kulup12).
  const rcKey = pick(CFG.RC_KEY_IOS, CFG.RC_KEY_ANDROID);
  if (P.Purchases && rcKey) {
    const RC = P.Purchases, pre = CFG.PRODUCT_PREFIX || '', IDS = ['inci60', 'akce5000', 'reklamsiz', 'istakalar', 'koleksiyon'];
    const SUBS = ['kulup1', 'kulup6', 'kulup12'];   // Kulüp üyeliği: mağazada abonelik olarak tanımlanır
    const store = {};   // oyun kimliği -> mağaza ürünü
    const ready = Promise.resolve(RC.configure({ apiKey: rcKey }))
      .then(() => RC.getProducts({ productIdentifiers: IDS.map(id => pre + id), type: 'NON_SUBSCRIPTION' }))
      .then(r => { ((r && r.products) || []).forEach(p => { const id = String(p.identifier).slice(pre.length); if (IDS.indexOf(id) >= 0) store[id] = p; }); })
      .catch(() => {})
      .then(() => RC.getProducts({ productIdentifiers: SUBS.map(id => pre + id), type: 'SUBS' }))
      .then(r => { ((r && r.products) || []).forEach(p => { const id = String(p.identifier).slice(pre.length).split(':')[0]; if (SUBS.indexOf(id) >= 0) store[id] = p; }); })
      .catch(() => {});
    window.CINTEMANI_BILLING = {
      price(id) { return store[id] ? store[id].priceString : ''; },
      purchase(id) { return ready.then(() => store[id] ? RC.purchaseStoreProduct({ product: store[id] }).then(() => true, () => false) : false); },
      // Etkin abonelikler (Kulüp): açılışta ve bağlantı gelince sorulur; liste boşsa üyelik biter.
      active() { return ready.then(() => RC.getCustomerInfo()).then(r => (((r && r.customerInfo) || {}).activeSubscriptions || []).map(x => String(x).slice(pre.length).split(':')[0])); },
      restore() { return ready.then(() => RC.restorePurchases()).then(r => (((r && r.customerInfo) || {}).allPurchasedProductIdentifiers || []).map(x => String(x).slice(pre.length))); }
    };
  }
})();
