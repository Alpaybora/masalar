# Alpaybora Masalar — Ortak Çekirdek Deposu

Bu depo, tüm Alpaybora masa oyunlarında kullanılan **ortak çekirdek** dosyalarını içerir.

## Nedir?

Tintema'nın (Triominos'tan esinlenen masaüstü platform oyunu) oyun kuralları **dışındaki** her şey: mağaza, ekonomi, günlük sistemler, avatarlar, güvenlik, IAP, reklamlar ve daha fazlası. Yeni bir oyuna başlarken bu repo temel alınır.

## Dosya yapısı

```
masalar/
├── README.md          ← bu dosya
├── CEKIRDEK.md        ← kapsamlı teknik referans belgesi (26 bölüm)
├── js/
│   ├── config.js      ← yapılandırma şablonu (oyuna özgü değerler boş)
│   ├── native.js      ← Capacitor/native köprüsü (değiştirmeden kopyala)
│   ├── alpaybora-network.js  ← Alpaybora Oyun Ağı (değiştirmeden kopyala)
│   └── i18n.js        ← 50 dil desteği altyapısı
└── lang/              ← dil dosyaları (TR, EN + 48 dil)
```

## Yeni oyun başlatmak

1. `CEKIRDEK.md` dosyasını oku (26 bölüm, her sistem açık)
2. `js/config.js` şablonunu doldur:
   - `PRODUCT_PREFIX` → `'com.alpaybora.OYUN_ADI.'`
   - `P_KEY` → benzersiz bir string
   - `RC_KEY_IOS` / `RC_KEY_ANDROID` → RevenueCat anahtarları
   - `ADMOB_REWARDED_IOS` / `ADMOB_REWARDED_ANDROID` → AdMob birimleri
3. `native.js` ve `alpaybora-network.js` değiştirmeden kopyala
4. `i18n.js` ve `lang/` klasörünü kopyala; oyuna özgü metinleri güncelle
5. `logic.js` → **her oyun için sıfırdan yazılır**, buradan alınmaz

## Önemli kurallar

- **`logic.js` buraya eklenmez** — oyun kuralları her oyun için özeldir
- **`native.js` ve `alpaybora-network.js` değiştirilmez** — olduğu gibi kullanılır
- **APK build lokal yapılır**: `git pull && npx cap sync android && cd android && ./gradlew assembleDebug`
- **Diller en son** eklenir: geliştirme boyunca TR + EN yeter

## Kaynak

Tintema v71 (28 Kasım 2026) — github.com/Alpaybora/Tintema
