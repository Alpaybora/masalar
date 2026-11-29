// ======================================================
// ALPAYBORA ORTAK ÇEKİRDEK — config.js ŞABLONU
// Her yeni oyunda bu değerleri oyuna özgü doldurun.
// ======================================================

window.CINTEMANI = {
  // ---- Yayın anahtarları ----
  YAYIN: false,        // MAĞAZA DERLEMESİNDE true; test anahtarlarını zorla kapatır, günlük ödülleri sunucu saatine bağlar
  TIME_URL: 'https://www.google.com/generate_204',   // güvenilir saat: yanıtın Date başlığı okunur (yalnız uygulamada, CapacitorHttp ile)

  // ---- Geliştirme anahtarları (mağaza sürümünde false) ----
  HEPSI_ACIK: true,   // tüm seviyeler, biçimler, taşlar, masalar, zeminler, avatarlar, Kulüp ve bol akçe/inci açık
  DEV_TOOLS: true,    // "Test: ..." kısayollarını gösterir
  DENEME_ALIM: true,  // deneme/test reklam sayacı; MAĞAZA SÜRÜMÜNDE false
  ADS_TESTING: true,  // yayından önce false; true iken yalnız deneme reklamı gösterilir

  // ---- Kayıt sürümü ----
  SAVE_VERSION: 1,    // kayıtlı oyun biçimi değiştiğinde artır; eski kayıt atılır

  // ---- OYUNA ÖZGÜ DEĞİŞTİRİLECEKLER ----
  // Aşağıdaki boş değerleri her oyun için doldurun:

  // RevenueCat anahtarları
  RC_KEY_IOS: '',             // appl_... ile başlar
  RC_KEY_ANDROID: '',         // goog_... ile başlar

  // Ürün kimliği öneki — oyuna özgü olmalı
  // Tintema örneği: 'com.cintemani.cintemani.'
  // Bizingo örneği: 'com.alpaybora.bizingo.'
  PRODUCT_PREFIX: 'com.alpaybora.OYUN_ADI.',

  // AdMob reklam birimi kimlikleri (ca-app-pub-.../...)
  ADMOB_REWARDED_IOS: '',
  ADMOB_REWARDED_ANDROID: '',

  // Analytics
  ANALYTICS: false,           // true: onay veren oyuncunun olayları Firebase Analytics'e gider
  PRIVACY_URL: '',            // gizlilik metninin adresi; onay penceresinde ve mağaza sayfasında kullanılır
};

// Mağaza derlemesi koruması: YAYIN açıksa test yolları burada da kapatılır
if (window.CINTEMANI.YAYIN) Object.assign(window.CINTEMANI, {
  DEV_TOOLS: false,
  DENEME_ALIM: false,
  HEPSI_ACIK: false,
  ADS_TESTING: false
});

// ======================================================
// YENİ OYUNDA DEĞİŞTİRİLECEK DİĞER KISIMLAR (app.js):
//
// P_KEY     → oyuna özgü imzalı kayıt anahtarı (farklı tahmin edilemez string)
//             örn: const P_KEY = 'bizingo_8x7q2';
//
// APP_ID    → 'com.alpaybora.OYUN_ADI'  (Capacitor config ile eşleşmeli)
//
// LANGS     → i18n.js — başlangıç için Tintema'nın aynısını alıp
//             oyuna özgü metinleri değiştirmek yeterli
//
// logic.js  → Her oyun kendi logic.js dosyasını sıfırdan yazar.
//             Ortak çekirdekten hiç kod alınmaz!
// ======================================================
