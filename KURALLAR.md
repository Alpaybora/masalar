# Çalışma kuralı

Kullanıcı kararı, 29 Kasım 2026: "Masa oyunlarında yaptığımız her düzenleme ve geliştirme ortak depoya girsin ve oyunlara kurulum betiğiyle kurulsun. Sonra bütün masa oyunlarına uygulansın."

## Kural

1. **Önce ortak depo.** Bir masa oyununda yapılan, başka masa oyununda da işe yarayacak her düzenleme ve geliştirme bu depoya girer (`moduller/`). Yalnız o oyuna ait olan (oyunun kuralları, kendi tahtası, kendi görselleri) oyunun deposunda kalır.
2. **Oyuna betikle kurulur.** Ortak dosya oyuna elle kopyalanmaz: `node kur.js <oyun klasörü>`.
3. **Ortak dosya oyunun içinde düzenlenmez.** `masalar.kilit.json` içinde adı geçen dosyalar ortak depoya aittir. Oyunun içinde değiştirilirse `--denetle` hata verir.
4. **Sonra bütün masa oyunlarına.** Değişiklik `oyunlar.json` içindeki bütün oyunlara kurulur, her oyunun kendi sınamaları koşulur, depolar gönderilir.

## Bir geliştirme nasıl yapılır

1. Depoları yan yana indir (üst klasörde `masalar`, `tintema`, `izkapan`, `bizingo`).
2. Değişikliği yap:
   - Doğrudan burada, modülün kaynak dosyasında (`moduller/<modül>/dosyalar/`; Oyun Ağı için `js/alpaybora-network.js`); ya da
   - bir oyunun içinde deneyip beğenince geri al: `node kur.js ../izkapan --al kit/shell.js`.
3. `SURUM` dosyasındaki sayıyı bir artır, `DEGISIKLIKLER.md` başına ne değiştiğini yaz.
4. `node test/kur-test.js` (betiğin kendi sınaması).
5. Bütün oyunlara kur: `node kur.js --hepsi ..`
6. Her oyunda o oyunun sınamalarını koş (Tintema: `npm test` ve `test/`; İzkapan: `npm test` ve `tests/`; Bizingo: `tools/duman.js` ve ötekiler).
7. Önce bu depoyu, sonra oyunların depolarını gönder. Derleme isteniyorsa oyunun gönderim iletisine `[derle]` yazılır; yazılmazsa derleme çalışmaz.

## Yeni ortak parça (modül) eklemek

`moduller/<ad>/modul.json` ve `moduller/<ad>/dosyalar/`. `modul.json`:

```json
{ "aciklama": "ne işe yarar",
  "dosyalar": [ { "kaynak": "dosya.js", "hedef": "{kit}/dosya.js" } ],
  "sonra": [ "kurulumdan sonra oyunun kökünde çalışacak komut (isteğe bağlı)" ],
  "oyunda": "oyunun kendi dosyalarında yapılması gereken bağlantı (script etiketi, çağrı)" }
```

Hedefteki `{kit}`, `{oyun}`, `{araclar}` oyunun `masalar.json` dosyasındaki `yollar` ile dolar; `{id}` oyunun kimliğidir. Dosya her oyunda bayt bayt aynı olmalıdır: oyuna göre değişen şey dosyanın içine yazılmaz, oyunun kendi dosyasından (yapılandırma, `GAME` alanı, `data-` özniteliği) okunur.

## Yeni masa oyunu eklemek

1. `oyunlar.json` içine yaz.
2. Oyunun köküne `masalar.json` koy (örnek: `ornek/masalar.json`).
3. `node kur.js <oyun klasörü>`; modüllerin `oyunda` notlarındaki bağlantıları yap.
4. Oyunun sınama komutuna denetimi ekle: `node ../masalar/kur.js . --denetle`.

## Kilit dosyası

`masalar.kilit.json` içindeki `surum`, o oyuna bir şey kuran son ortak sürümdür. Başka oyunun modülü için yapılan sürüm artışı kilidi değiştirmez; o oyunda gönderilecek bir şey çıkmaz.

## Bekleyen dosya

Bir oyunun kendi kopyası ortak sürümden ayrılmışsa ve hemen birleştirilemiyorsa `masalar.json` içinde `beklet` listesine **nedeniyle** yazılır. Betik o dosyayı atlar ve her kurulumda, her denetimde sayısını söyler. Bekleyen dosya borçtur: birleştirilince listeden çıkar.

## Oyun Ağı kataloğu

Bütün Alpaybora oyunlarının listesi tek yerdedir: `js/alpaybora-network.js` (OYUNLAR) ve `moduller/ag/dosyalar/ag_yerel.py` (OYUNLAR, GIZLI). İkisi aynı olmalıdır; `test/kur-test.js` bunu denetler. Tavla oyunları (Gulbaha, Hapis, Ters Tavla) aynı dosyayı kendi depolarında taşır: katalog değişince onlara da işlenmelidir.

## Yerli uygunluk: Android ve iOS (kullanıcı kararı, 30 Kasım 2026)

"Tüm oyunlar Android ve iOS'un son sürümlerine uyumlu ve uygun hale getirilecek." Ölçüt tek dosyadadır: **`yerli.json`** (bu depoda ve tavlalar deposunda aynı). Denetim: `node tools/yerli-denetle.js` (oyunlar yan yana indirilmişse hepsini denetler) ya da `node tools/yerli-denetle.js ../<oyun>`.

- **Android:** hedef ve derleme API **36** (Android 16), en az API 24, Java 21, Gradle 8.14.3, AGP 8.13.0. Google Play 31 Ağustos 2026'dan beri yeni uygulama ve güncellemelerde API 36 ister. İş akışı SDK platformunu kendisi kurar (`platforms;android-36`, `build-tools;36.0.0`); koşucu imajında bulunmayabilir.
- **iOS:** koşucu **`xcode-27`**, **iOS 27 SDK** (en yeni; kullanıcı kararı, 30 Kasım 2026). Apple'ın bugünkü alt sınırı 28 Nisan 2026'dan beri Xcode 26 / iOS 26 SDK'dır ve Nisan 2027'de 27'ye çıkması bekleniyor; ölçüt şimdiden orada. `macos-15` imajındaki en yeni Xcode 16.4'tür (iOS 18 SDK) ve yüklemeler geri çevrilir. İş akışı derlemeden önce SDK'nın ana sürümünü okur ve 27'nin altındaysa anlaşılır bir hatayla düşer.
- **Uygulamanın çalıştığı en düşük iOS 15.0'dır ve öyle kalır.** `IPHONEOS_DEPLOYMENT_TARGET` ile SDK karıştırılmamalı: 27.0 yapılırsa oyun yalnız iOS 27 telefonlara kurulur (Tintema'da 30 Kasım 2026'da böyle bulundu, geri alındı).
- **Capacitor:** en yeni kararlı sürüm (şu an 8.6.3). `npm ci` kullanan iş akışının deposunda `package-lock.json` bulunmalı, yoksa derleme ilk adımda düşer.
- Yeni bir mağaza koşulu çıkınca önce `yerli.json` güncellenir (iki depoda birden), sonra bütün oyunlara uygulanır ve denetim koşulur.

## Düzen (kullanıcı kararı, 30 Kasım 2026: "üst menü barlarını tavla oyunlarındaki düzene al")

Bütün masa oyunlarında oyun ekranının üst satırı tavla oyunlarındaki düzendedir; yeni masa oyunu da böyle açılır. Kaynak: `moduller/duzen/dosyalar/ortak-duzen.css` (tavlalar `kit/gorunum.css` bölüm 0-3 ile aynı kurallar) ve `masa-duzen.js`.

- Dik ekranda tek hat (30 Kasım 2026 kararı): üst bantta oyuncu kartı | oyunun adı | oyuncu kartı; altında bütün eni kullanan düğme satırı: Kurallar (yarım boy, yalnız simge) · Profil · bakiye · Yeni oyun · altın Mağaza · Hediye. Bakiye Profil'in yanında küçük bir rozettir (altın üstte, inci altta; dokununca Mağaza açılır).
- Oyuncu kartında avatar ve **isim** üstte, **seviye** ve puan altta yazar.
- Profil, Yeni oyun ve Mağaza simgeyle **ve yazıyla** 3B şerit olarak durur. Pencerelerdeki bakiye rozeti her temada koyu yazılıdır.
- Sahne: tahtanın altında ayrı fon yoktur, tahta arka zeminin üstünde durur; bütün tahtalarda ışık ve toz katmanı (3B hava) vardır; yatık telefonda tahta ekran yüksekliğine sığar.
- Alt düğmeler ekran eninden biraz dardır (%90), ortadadır; dokunma alanı 44 pikselin altına inmez (29 Kasım kararı).
- Tavlalarda üst satır değişirse buraya da işlenir; `node test/duzen-test.js` ayrışmayı gösterir.
- Tintema kendi koduyla çalıştığı için aynı düzeni `www/css/app.css` sonundaki "Masa düzeni" bölümünde taşır; düzen değişince oraya da işlenir.
- 29 Kasım'daki ilk düzen (dar kutu, isim yok, büyük yazılı dört düğme) bu kararla kalktı.

## Diller
- 30 Kasım 2026 kararı: ortak depo yalnız Türkçe (kaynak) ve İngilizce taşır. Öteki dillerin dosyaları kaldırıldı; dil listesinde yalnız TR ve EN var (`LANG_LIST`; öteki satırlar `LANG_SONRA`da bekler). Diller en sona kalır, yayından önce geri eklenir.
