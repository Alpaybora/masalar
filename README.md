# Alpaybora Masalar — Ortak Çekirdek Deposu

Bu depo, tüm Alpaybora masa oyunlarında kullanılan **ortak çekirdek** dosyalarını ve onları oyunlara kuran **kurulum betiğini** içerir.

**Kural (29 Kasım 2026):** masa oyunlarında yapılan her düzenleme ve geliştirme önce bu depoya girer, oyunlara `kur.js` ile kurulur, sonra bütün masa oyunlarına uygulanır. Adımlar: `KURALLAR.md`.

- **Android/iOS uygunluğu:** ölçüt `yerli.json`, denetim `node tools/yerli-denetle.js` (bkz. `KURALLAR.md`).

## Nedir?

Tintema'nın (Triominos'tan esinlenen masaüstü platform oyunu) oyun kuralları **dışındaki** her şey: mağaza, ekonomi, günlük sistemler, avatarlar, güvenlik, IAP, reklamlar ve daha fazlası. Yeni bir oyuna başlarken bu repo temel alınır.

## Dosya yapısı

```
masalar/
├── README.md          ← bu dosya
├── KURALLAR.md        ← çalışma kuralı: geliştirme nasıl girer, nasıl kurulur
├── CEKIRDEK.md        ← kapsamlı teknik referans belgesi (26 bölüm)
├── kur.js             ← kurulum betiği
├── oyunlar.json       ← masa oyunlarının kaydı
├── SURUM, DEGISIKLIKLER.md
├── moduller/          ← betikle kurulan ortak parçalar (ag, cekirdek, duzen, seramik)
├── test/kur-test.js   ← betiğin sınaması
├── js/                ← Tintema çekirdeği (başvuru kopyası)
│   ├── config.js      ← yapılandırma şablonu (oyuna özgü değerler boş)
│   ├── native.js      ← Capacitor/native köprüsü (değiştirmeden kopyala)
│   ├── alpaybora-network.js  ← Alpaybora Oyun Ağı (tek kopya; oyunlara kur.js kurar)
│   └── i18n.js        ← 50 dil desteği altyapısı
├── css/, fonts/, img/, index.html   ← Tintema çekirdeğinin stil ve görselleri
└── lang/              ← dil dosyaları (yalnız TR kaynak ve EN; öteki diller en sona kalır)
```

## Kurulum betiği

```
node kur.js ../izkapan             # kur
node kur.js ../izkapan --fark      # ne değişecek, yazmadan göster
node kur.js ../izkapan --denetle   # ortak dosyalar oyunda elle değişmiş mi, ortak depo ilerlemiş mi
node kur.js ../izkapan --al kit/shell.js   # oyunda yapılan değişikliği ortak depoya taşı
node kur.js --hepsi ..             # kayıtlı bütün oyunlara (depolar yan yana indirilmişse)
node test/kur-test.js              # betiğin sınaması
```

Her oyun kökündeki `masalar.json` ile hangi modülü istediğini ve klasör yollarını söyler; kurulumdan sonra `masalar.kilit.json` oluşur. Kilit dosyasında adı geçen dosyalar bu depoya aittir, oyunun içinde elle düzenlenmez. Gereken: Node 18 ya da üstü; `ag` modülünün kurulum sonrası komutu için Python 3.

| Modül | İçinde | Kurulu olduğu oyunlar |
|---|---|---|
| `ag` | Alpaybora Oyun Ağı (`js/alpaybora-network.js`) ve yerel ayar betiği (`ag_yerel.py`) | Tintema, İzkapan, Bizingo, Komikan |
| `cekirdek` | Kit çekirdeği: kabuk, ekonomi, mağaza iskeleti, görevler, Kulüp, ölçüm, günün bulmacası, çekirdek metninin İngilizcesi | Bizingo, İzkapan, Komikan |
| `duzen` | Dikey telefon düzeni, puan kutusunda seviye, okunur mağaza | Bizingo, İzkapan, Komikan |
| `seramik` | Seramik taşlar: 6 takım (12 taş) üstten görsel ve gerçek 3B model paketi (`img/seramik/`, `glb/seramik.json`); kaynak tavlalar `uretim/seramik-taslar` | İzkapan, Komikan |
| `takim` | Takımlar: aynı temanın tahtası ve taşları tek dokunuşla (6 tema); katalog, mağaza rafı, taş görselleri, 3B paketler, tahta dokuları (`masa-takim.js`, `img/tas/`, `glb/tasp/`, `img/tahta/`) | Bizingo, İzkapan, Komikan |

## İki çekirdek

Masa oyunları bugün iki ayrı kod tabanı üstünde duruyor:

- **Tintema çekirdeği** (kökteki `js/`, `css/`, `lang/`, `img/`, `fonts/`; belge `CEKIRDEK.md`): Tintema'nın kendi kodu. Tintema bunu kullanır.
- **Kit çekirdeği** (`moduller/cekirdek/`): Gulbaha'dan gelen `kit/` klasörü. İzkapan ve Bizingo bunu kullanır.

İkisinde ortak olan tek dosya Oyun Ağı'dır; o yüzden üç oyuna da betikle kurulan ilk parça odur. Tintema çekirdeğindeki sistemlerin modüle çevrilmesi ayrı bir iştir (aşağıda).

## Yeni oyun başlatmak

1. `CEKIRDEK.md` dosyasını oku (26 bölüm, her sistem açık)
2. `oyunlar.json` içine oyunu yaz, oyunun köküne `masalar.json` koy (örnek: `ornek/masalar.json`), `node kur.js <oyun klasörü>` çalıştır
3. `js/config.js` şablonunu doldur:
   - `PRODUCT_PREFIX` → `'com.alpaybora.OYUN_ADI.'`
   - `P_KEY` → benzersiz bir string
   - `RC_KEY_IOS` / `RC_KEY_ANDROID` → RevenueCat anahtarları
   - `ADMOB_REWARDED_IOS` / `ADMOB_REWARDED_ANDROID` → AdMob birimleri
4. `i18n.js` ve `lang/` klasörünü kopyala; oyuna özgü metinleri güncelle
5. `logic.js` → **her oyun için sıfırdan yazılır**, buradan alınmaz

## Önemli kurallar

- **`logic.js` buraya eklenmez** — oyun kuralları her oyun için özeldir
- **`native.js` ve `alpaybora-network.js` oyunun içinde değiştirilmez** — değişiklik burada yapılır, betikle kurulur
- **APK build lokal yapılır**: `git pull && npx cap sync android && cd android && ./gradlew assembleDebug`
- **Diller en son** eklenir: geliştirme boyunca TR + EN yeter

## Bekleyenler

- **Tintema çekirdeği modüle çevrilmedi:** kökteki `js/native.js`, `js/i18n.js`, `js/config.js`, `css/`, `lang/` şimdilik başvuru kopyasıdır, betik bunları kurmaz. Tintema'nın `www/js/app.js` dosyasındaki sistemler (mağaza, günlük sistemler) tek dosyanın içinde olduğu için parça parça kurulamaz.
- **Bizingo'nun deposu yok.**
- **Tavla oyunları** (Gulbaha, Hapis, Ters Tavla) aynı kit çekirdeğini ve Oyun Ağı dosyasını kendi depolarında taşır; `tavlalar` deposu ayrı.

## Kaynak

Tintema v71 (28 Kasım 2026) — github.com/Alpaybora/Tintema. Kit çekirdeği ve görünüm: Gulbaha v99 (29 Kasım 2026) — github.com/Alpaybora/Gulbaha.
