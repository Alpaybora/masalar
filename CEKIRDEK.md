# Masaüstü Platform Oyunları — Ortak Çekirdek (Tintema'dan)

Tintema'da (Triominos'tan esinlenen masaüstü platform oyunu) oyunun kuralları dışında geliştirilen her sistem. Yeni bir masaüstü platform oyununa doğrudan taşınacak biçimde listelendi.

**Kaynak kod:** github.com/Alpaybora/Tintema  
Dosyalar: `www/js/app.js`, `www/js/logic.js`, `www/css/app.css`, `www/js/native.js`, `www/js/config.js`  
**Son durum: v71 (28 Kasım 2026)** — 50 dil desteği, iOS 27 SDK uyumu, mağaza yeniden yapısı

---

## 0. Çalışma kuralları (kullanıcı kararları)
- Her oyunun başında **eğitim (training)**: oyuncuya önce oyun öğretilir.
- **Diller en son**: geliştirme boyunca yalnız TR + EN; oyun bitince son iş kalan dilleri tamamlamak.
- Commit/push yalnız kullanıcı isteyince. IPA/TestFlight yüklemesi, şifre, doğrulama kodu, vergi/banka, sözleşme onayı kullanıcıda.
- Test anahtarları geliştirme boyunca açık; mağaza derlemesinde tek anahtarla (`YAYIN: true`) kapanır.
- **Yeni oyuna başlarken bu belgeyi oku**, sonra `Yeni oyuna taşırken sıra` bölümünü takip et.

---

## 1. Teknik iskelet
- **Capacitor** (iOS + Android), oyun `www/` içinde düz HTML/CSS/JS, derleme adımı yok.
- **Android APK**: `.github/workflows/android-apk.yml` — main'e her push'ta debug APK derler, Releases ve `apk` dalına koyar.
- **iOS IPA**: `.github/workflows/ios-ipa.yml` — GitHub Actions macOS runner, yapı numarası tarih-saat tabanlı (her yüklemede büyür).
- **Tek dosya sürüm**: `tools/tek-dosya.py` (görselleri gömer, bağlantısız denenir).
- **Sürüm etiketi**: betik/stil yollarında `?v=NN`, her yayında artırılır.
- **Yükleme koruması**: 4 sn'de hazır değilse "Yenile" kutusu.
- **config.js anahtarları**: `DEV_TOOLS`, `DENEME_ALIM`, `HEPSI_ACIK` (her şey açık), `ADS_TESTING`, `YAYIN` (true → hepsini zorla kapatır, günlük ödülleri sunucu saatine bağlar), `TIME_URL`, `NO_CINE`, `SAVE_VERSION`.
- **Testler**: Playwright (Python) `test/toplu.py` (22 kontrol), `npm test` kural simülasyonu, `npm run eco` ekonomi modeli, `npm run i18n` dil kapsamı.
- **APK build lokal yapılır** — cloud'da Maven/Google repo blokludur:
  ```bash
  git pull && npx cap sync android && cd android && ./gradlew assembleDebug
  ```

---

## 2. İlerleme ve zorluk
- **12 seviye, 4 lig** (Basit, Orta, Zor, Usta) — `STAGES` tablosu: lig, ad, giriş ücreti, rakip gücü, hamle süresi, seviyeye özel kural farkı. Lig kuralları `LEVEL_RULES`.
- **Seviye açma**: en üst açık seviyede lige göre 1/2/3/3 galibiyet (`NEED_WINS`); inciyle erken açma (`OPEN_COST`).
- **Ödül**: kazanan girişin 2 katı (Zor/Usta 1,8 kat, `TABLE_CUT`); beraberlikte iade.
- **Özel masalar** (seviye zincirinden bağımsız): Harf masası, Yedili masa, Takım masası (2'ye 2), Sembol masası, Karışık masa.
- **Rakip yapay zekâsı** güce göre; zor liglerde pas yok, çekiş sınırı ve cezası.
- **Rütbe** (`RANKS`): ustalık puanı, rütbe ödülü artırır, her rütbede hediye.
- **Alıştırma** ve aynı telefonda iki kişilik: ücretsiz, ödül yok. Çevrimdışıyken yalnız alıştırma.
- **Yardımlı galibiyet**: ipucu alınan maçta ödül/ilerleme yok.

---

## 3. Ekonomi (iki para)
- **Akçe** (oyun içi, kazanılır): giriş ücretleri, masa/zemin alımı, akçe→inci çevirme (1.500 → 5, günde 3), ıstaka kiralama.
- **İnci** (değerli, satın alınır): ipucu, ek süre, taş setleri, ıstakalar, zeminler, avatarlar, erken seviye açma.
- **Teşvikler**: seri bonusu (+%3, en çok +%15), günlük hediye (7 günlük döngü), teselli kesesi (3 kayıptan sonra %25), kazanma incisi (en üst 3 açık seviyede, günde 5 oyun), rütbe hediyeleri.
- **Günlük tavanlar** (`TAVAN`): kazanma incisi, akçe→inci, "akçem bitti" yardımı.
- **İlke**: sahte geri sayım, sahte kıtlık, gizlice ayarlanan rakip yok.
- **Kit çekirdeği (İzkapan, Bizingo ve tavlalar), 29 Kasım 2026:** günün yalnız ilk galibiyeti inci verir (`Kit.eco.cfg.winInciGun = 1`, oyun `GAME.eco` ile değiştirebilir; 0 sınırsız). "İncin yetmiyor" penceresinde önce Oyun Ağı kartı; ağ kurulum ödülü 40; reklamla bedava inci çekirdekte (`adInci`: reklam başına 3, günde 3; `Kit.shell.bedavaInci()`). Karar: tavlalar `disiplin/KARARLAR.md`, Ekonomi.
- **Ekonomi modeli** (`tools/eco.js`): oyuncu tipleri (temkinli/atak), 300 oyunluk simülasyon. `npm run eco` ile çalıştır.

### Temel ekonomi fonksiyonları
```js
function paintPurse() { /* üst bar para göstergelerini günceller */ }
function addAkce(n)   { progress.akce += n; saveProgress(); paintPurse(); }
function addInci(n)   { progress.inci += n; saveProgress(); paintPurse(); }
function spendInci(n) { /* yeterli inci var mı kontrol → harca → kaydet */ }
```

---

## 4. İmzalı Kayıt Sistemi (Signed Save)

Oyuncu ilerlemesi localStorage'da çifte hash ile korunur.

```js
// P_KEY her oyun için benzersiz olmalı (config.js'den gelir)
const P_KEY = CFG.P_KEY;  // örn: 'bizingo-ilerleme'

function sigOf(data)   { /* SHA-256 benzeri çifte hash */ }
function readSigned()  { /* JSON.parse + imza doğrulama → progress nesnesi */ }
function writeSigned() { /* progress nesnesini imzalı yaz */ }
function saveProgress(){ writeSigned(); }
function creditProgress(key, val) { progress[key] = val; saveProgress(); }
```

**progress nesnesi şeması** (tüm oyunlarda ortak temel):
```js
{
  xp: 0,       // toplam XP (rütbe için)
  kmax: 0,     // en yüksek açık seviye
  inci: 0,     // inci cüzdanı
  akce: 0,     // akçe cüzdanı
  games: 0,    // toplam maç
  wins: 0,     // kazanılan maç
  settings: {} // kullanıcı ayarları
  // oyuna özgü alanlar buraya eklenir
}
```

---

## 5. Mağaza (Çarşı) — 8 Sekme

### Sekme yapısı
| Sekme ID | Ad | İçerik |
|---|---|---|
| `one` | Öne çıkan | Kampanya, günün fırsatı, üyelik banner'ı |
| `tas` | Taşlar | Taş setleri (12 renk seramik + koleksiyonlar) |
| `istaka` | Istakalar | Raf görselleri |
| `masa` | Masalar | Oyun tahtası görünümleri + özel tasarım (OZ) |
| `zemin` | Zeminler | Arka plan görselleri |
| `avatar` | Avatarlar | 7 grup avatarlar |
| `ses` | Sesler | Anlatıcı stilleri |
| `inci` | İnci ve üyelik | Üyelik paketleri, inci paketleri, reklamsız |

```js
function showShopDlg(tab)        { /* 'one'|'tas'|'istaka'|'masa'|'zemin'|'avatar'|'ses'|'inci' */ }
function shopTabsApply(keepTop)  { /* sekme çubuğunu ekle, kaydırma pozisyonunu koru */ }
```

---

## 6. Kampanya Sistemi (KAMPANYA)

Gerçek indirim, yapay aciliyet yok.

```js
const KAMPANYA = {
  bitis: '2026-12-31',  // bitiş tarihi (ISO)
  oran: 0.30,            // %30 indirim
  ad: tx('Yeni koleksiyon kampanyası')
};

function kampanyaAktif() {
  return nowMs() <= Date.parse(KAMPANYA.bitis + 'T23:59:59+03:00');
}

function fiyatOf(kind, id) {
  // { p: ödenecek, o: liste fiyatı, ind: indirimli mi }
}

function yeniMi(kind, id) {
  // kind: 'set'|'rack'|'zem'|'av'
  // Son 30 günde eklenmiş mi?
}
```

---

## 7. RevenueCat — IAP ve Üyelik

### Ürün tanımları (config.js'de `PRODUCT_PREFIX` ile belirlenir)
```js
// Üyelik
`${PREFIX}kulup1`   // aylık
`${PREFIX}kulup6`   // 6 aylık
`${PREFIX}kulup12`  // yıllık

// Tek seferlik
`${PREFIX}inci60`       // 60 inci paketi
`${PREFIX}akce5000`     // 5000 akçe paketi
`${PREFIX}reklamsiz`    // reklam kaldırma
`${PREFIX}istakalar`    // tüm ıstakalar
`${PREFIX}koleksiyon`   // premium koleksiyon paketi
```

### Üyelik durumu
```js
function kulupSync()  { /* RevenueCat'ten aktif subscription bilgisini çek */ }
function kulupAktif() { /* boolean — üye mi? */ }
function cdSettle()   { /* countdown timer — üyelik bitiş tarihi göster */ }
```

---

## 8. Reklam Sistemi (Ads)

### Mevcut yerleşimler
1. **Banner** — alt bar, maç sırasında gösterilir
2. **Interstitial** — maç biterken, üye değilse
3. **Rewarded** — oyuncu isteğiyle izler, ödül alır

### Yeni oyunlara eklenecek 3 rewarded yerleşim
```
1. Günlük bonus ×2:  "İzle → bugünkü bonus 2 katına çıkar"
2. Mağaza reklamı:   Günde 3 kez izle → X akçe kazan (mağaza sekmesi)
3. Acemi başlangıç:  İlk seviye için tek seferlik başlangıç paketi
```

---

## 9. Günlük sistemler

### Günlük Önizleme (tanitim)
```js
// Günde 1 kez, oyuncu oyun sayısına göre seed'li RNG ile seçilir
function tanitimOffer() { /* Seed'li RNG → bugünün ücretsiz item'ını döndür */ }
```

### Hediye Teklifi (giftOffer)
```js
const GIFT = { daily: 2, gap: 3, p: 0.3 };
function giftOffer()  { /* 3 seçenek — en uzun süredir teklif edilmeyen kategoriden */ }
function offerPick()  { /* Hediye kullanıldıysa → onu teklif et; yoksa rastgele */ }
```

### Maç Sonu Teklif
```js
const OFFER = { skip: 3, daily: 2, gap: 4, p: 0.4 };
// 3 maç atla, sonra günde max 2, en az 4 maç aralık, %40 olasılık
```

### Süreli Paket (sureAsk)
```js
const SURE = { first: 7, next: 3, gap: 30, after: 3 };
// İlk seferde 7 gün; sonrakiler 3 gün, min 30 gün arayla
```

---

## 10. Avatar Sistemi

### Gruplar ve fiyatlar
```js
const AV_PRICE = { std: 15, lux: 40 }; // inci
const AV_DEF = 'tn_ucgen'; // varsayılan (oyuna göre değiştir)

// 7 grup: free, duygu, iznik, dunya, lux, tek, odul
```

### Duygusal avatar
```js
const DUYGULAR = ['sakin','mutlu','sevinc','dusunceli','saskin','uzgun'];

function duyguOf(k) {
  // Oyun durumuna göre duygu döndür — oyuna özgü mantık
}

function duyguHamle(oyuncu, toplamHamle) {
  if (toplamHamle >= 12) duyguVer(oyuncu, 'mutlu', 2400);
  if (toplamHamle >= 15) duyguVer(1 - oyuncu, 'saskin', 2400);
}
```

### Ödül avatarları
```js
const AV_ODUL = {
  [PREFIX + '_usta']: {
    ok: () => rankOf(progress.xp) >= 3,
    how: () => tx('Rütben {0} olunca açılır.', RANKS[3].name)
  },
  [PREFIX + '_sampiyon']: {
    ok: () => progress.kmax >= MAX_STAGE,
    how: () => tx('Son seviye açılınca açılır.')
  }
};
```

---

## 11. Anlatıcı Sistemi (Narrator)

```js
const VOICE_LANG = { tr: 'tr-TR', en: 'en-US' };
const ANL_PRICE = 20; // inci

const ANL = {
  std:    { name: tx('Standart'), price: 0, rate: 1, pitch: 1 },
  usta:   { price: ANL_PRICE, rate: 0.9,  pitch: 0.7 },
  neseli: { price: ANL_PRICE, rate: 1.12, pitch: 1.35 },
  sakin:  { price: ANL_PRICE, rate: 0.84, pitch: 1.05 }
};
```

---

## 12. Özel Masa Tasarımcısı (OZ Sistemi)

```js
const OZ = { max: 30, len: 12, inci: 120, packs: [3, 10] };

// 12 arkaplan rengi, 5 metin rengi
function applyOz()   { /* CSS değişkenlerini uygula */ }
function showOzDlg() { /* tasarımcı modalını aç */ }
```

---

## 13. Alpaybora Oyun Ağı

Her yeni Alpaybora oyununa eklenir, değiştirilmez.

```html
<!-- index.html'e ekle -->
<script src="js/alpaybora-network.js"></script>
```

```js
// localStorage key: 'alpayboraNet'
// - Ortak inci cüzdanı görünürlüğü
// - Çapraz oyun günlük görevler
// - "Keşfet": diğer Alpaybora oyunlarını tanıt
// - Oyun başarımlarını ağa yayımla
```

---

## 14. Görsel sistem
- **3B taşlar** SVG ile: gölge, kalınlık, sırlı üst yüz, cam yansıması, pah.
- **Açılış**: WebGL 3B sahne, yedek CSS açılış.
- **Kontrast sistemi**: `ring`/`ringx` CSS class'ları.

### CSS değişkenleri
```css
--tile-top     /* taş üst renk */
--tile-side    /* taş yan renk */
--tile-shadow  /* gölge */
--table        /* masa ana rengi */
--table-hi     /* masa vurgu */
--table-lo     /* masa ton */
--grid         /* ızgara rengi */
--bg           /* zemin rengi */
```

---

## 15. Ses Sistemi

Web Audio API, sentezlenmiş tonlar — harici ses dosyası yok.

```js
// Ses event tipleri (oyuna göre uyarla):
// 'koy', 'al', 'puan', 'bitti', 'kazan', 'kaybet', 'tik'
function snd(type) { /* Web Audio API ile ton çal */ }
```

---

## 16. Oyun Akışı / Boot Sırası

```js
function start(data) {
  // tasDoku() → loadProgress() → loadShapes() → applySet() →
  // applyStatic() → paintPurse() → loadStats() → track('ac')
  // İlk oyunsa: settings.train=true → eğitim turu
}

function boot(data) {
  if (data && data.G) { start(data); return; }
  opening(() => { booting = true; try { start(data); } finally { booting = false; } });
}
```

---

## 17. Responsive Üst Bar (fitTop)

```js
function fitTop() {
  // 5 adımlı sıkıştırma: t1 → t2 → t3 → t4 → t5
  // t5: fmtKisa() devreye girer
}

function fmtKisa(n) { /* 1200000 → "1.2Mn" */ }
```

---

## 18. Dokunma / Pointer Olayları

- El panelinden tahtaya sürükle-bırak (ghost tile)
- Tahta pan/pinch/zoom (SVG viewBox)
- Çift tıklama → orijinal görünüme sıfırla

---

## 19. Bildirim Banner'ı

```js
function banShow(text) {
  // 7 saniyelik animasyonlu bildirim banner'ı
}
```

---

## 20. Adil Dağıtım İstatistikleri

```js
function dealCount()   { /* Oyuncu başına dağıtım sayısını takip et */ }
function showDealDlg() { /* Dağıtım istatistik modalını göster (şeffaflık aracı) */ }
```

---

## 21. Android Geri Tuşu + Görünürlük Olayları

```js
// App.addListener('backButton', …)
// visibilitychange / pagehide
```

---

## 22. Oyuncu deneyimi
- İlk açılış turu (4 kart), biçim turları, kurallar penceresi.
- Profil (rütbe, galibiyet, en uzun seri).
- Büyüteç, "Şekillerim" galerisi, PNG paylaşımı.
- Kaldığı yerden devam.

---

## 23. Güvenlik ve hile önleme
- İmzalı kayıt + yedek, tek yönlü saat, sunucu saati (YAYIN'da).
- Yedek kodu: 72 saat geçerli, 7 günde bir geri yükleme.
- Yardımlı galibiyet görev ilerletmez.

---

## 24. Dış servis bağlantı noktaları (`native.js`)
- Firebase Analytics (`CINTEMANI_TRACK`), AdMob ödüllü reklam (`CINTEMANI_ADS`), RevenueCat (`CINTEMANI_BILLING`), StatusBar, Haptics, Network.
- **native.js olduğu gibi kopyalanır** — CINTEMANI_ isimlerini değiştirme.

---

## 25. i18n — 50 Dil Desteği
- **50 dil** (TR + EN + 48 ek dil), RTL dahil.
- `tx('TR_anahtar')` ile metin, `LANGS.xx` dosyaları (`www/js/lang/`).
- Diller **her zaman en son** eklenir.

---

## 26. ChatGPT görsel istem şablonları
- Lüks taş dokuları, ıstaka dokuları, 3B avatarlar.
- Hazır istemler: `oyunlar/tintema-*.md` dosyaları (proje belgelerinde).

---

## Yeni Alpaybora oyununa taşırken sıra

1. Capacitor iskeleti + config anahtarları + GitHub Actions APK + iOS IPA.
2. **Eğitim turu** ve alıştırma modu (zorunlu — tüm oyunlarda).
3. Seviye/lig tablosu (`STAGES`, `LEVEL_RULES`), rakip yapay zekâsı, kilit sistemi.
4. Akçe/inci ekonomisi, teşvikler, günlük tavanlar, ekonomi modeli.
5. Mağaza 8 sekme, kampanya sistemi, hediye denemesi, günün tanıtımı.
6. Günlük görev / bulmaca / Hemen oyna.
7. Görsel paket: 3B oyun öğeleri (SVG), açılış sahnesi (WebGL), uygulama simgesi.
8. Güvenlik: imzalı kayıt, tek yönlü saat, yedek kuralları.
9. Dış servis bağlantıları (Firebase, AdMob, RevenueCat).
10. `alpaybora-network.js` — index.html'e ekle (değiştirme).
11. 3 rewarded reklam yerleşimi: günlük bonus ×2, mağaza akçe, acemi başlangıç.
12. **En son**: diller (TR+EN önce, 50 dil oyun bitince).

### config.js'de oyuna özgü değiştirilecekler
```js
CFG.PRODUCT_PREFIX  // RevenueCat ürün prefix'i → 'com.alpaybora.OYUN.'
CFG.P_KEY           // localStorage anahtarı (benzersiz olmalı)
AV_DEF              // varsayılan avatar
AV_ODUL             // başarım avatarları
duyguOf()           // oyunun durumuna göre duygu mantığı
SOZ                 // anlatıcı cümleleri
KAMPANYA.bitis      // güncel tarih
window.TINTEMA_HAZIR → window.[OYUN]_HAZIR
```

---

*Bu belge Tintema'nın yayına giren halinden (2026-11-28) çıkarılmıştır. `logic.js` (oyun kuralları, hamle validasyonu, puan hesabı) her oyun için sıfırdan yazılır — bu belgede yer almaz.*
