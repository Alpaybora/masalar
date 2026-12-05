# Değişiklikler

## 25

- Yeni modül **renk-tas**: 12 renk takımı (24 taş) gerçek 3B model. Her takımın bir yüzü renk, karşısı beyaz. Renkler ΔE kuralıyla seçildi: beyazdan en az 40, takımlar birbirinden en az 22.
- Model paketleri sıkıştırılmaz. Denendi: quantize + EXT_meshopt_compression ile paket 54 KB'a iniyor ama oyunların 3B katmanı modelin parçalarını tek geometride birleştirirken düğüm dönüşümlerini yok sayıyor; quantize ölçeği düğüme yazdığı için taş üstten kare ve çapraz çizgili çiziliyor. Sıkıştırmasız 148 KB ve doğru.
- Bizingo bu modülü kullanıyor (`oyunlar.json`).

## 24 (30 Kasım 2026)
- duzen (Sahne): 3B hava katmanının ışığından alttaki koyu leke kaldırıldı (açık zeminde 2B tahtanın altında gri leke gibi görünüyordu).

## 23 (30 Kasım 2026)
- Diller: ortak depodan Türkçe ve İngilizce dışındaki bütün dil dosyaları kaldırıldı (çekirdek `lang/` 47 dosya, örnek uygulamanın `lang/` 48 dosyası). `LANG_LIST` yalnız TR ve EN; öteki satırlar `LANG_SONRA`da bekler. Cihaz dili başka bir dilse oyun İngilizce açılır. Oyunlarda eski `kit/lang/<kod>.js` dosyaları kur.js'ten sonra elle silinir (İzkapan'da silindi).

## 22 (30 Kasım 2026)
- oyunlar.json: Komikan'ın deposu github.com/Alpaybora/komikanadugo (klasör `komikanadugo`).

## 21 (30 Kasım 2026)
- Yeni masa oyunu: **Komikan** (puma ve köpekler; Mapuche av oyunu, Adugo tahtasıyla). `oyunlar.json` içine yazıldı; beş modül de kurulu (ag, cekirdek, duzen, seramik, takim). Deposu: github.com/Alpaybora/komikanadugo.
- ag: Komikan Oyun Ağı kataloğunda, Bizingo gibi `gizli` (kendi kopyası çalışır, öteki oyunların listesinde ve yerel sorgularında görünmez). Kardeş oyun bilgisi `d_komikan`, `b_komikan` (TR ve EN). Tavlalar deposundaki katalog kopyasına da işlenmeli.
- cekirdek: Figtree yazı tipleri (8 dosya, `fonts/`) modüle girdi; önce oyunlarda elle duruyordu, yeni oyunda eksik kalıp 404 veriyordu. İzkapan'daki kopyalar bayt bayt aynı.
- test/kur-test.js: kopya depoya `fonts/` da alınır.

## 20 (30 Kasım 2026)
- duzen (Sahne): yatık telefonda 3B/Görsel tahta ekran yüksekliğine sığar; tahtanın altındaki ikinci fon (sahne plakası, gölge, çerçeve) yok; bütün tahtalarda 3B hava: sıcak ışık nefes alır, havada toz (masa-duzen.js #stage'e .hava katmanını ekler), 3B ve Görsel tahtanın altında yere düşen gölge; Görsel tahtada resmin kare kenarları zemine erir. Önce İzkapan v67-v69'da denendi.

## 19 (30 Kasım 2026)
- duzen: dik telefonda oyuncu kartları üst bantta, oyunun adıyla aynı hatta (masa-duzen.js adı kartların arasına taşır); düğmeler (Kurallar yarım, Profil, bakiye, Yeni oyun, Mağaza, Hediye) alttaki satırda bütün eni kullanır, yazılar 11 px.

## 18 · 30 Kasım 2026

- **yerli.json**: iOS derlemesi en yeni SDK ile yapılır (kullanıcı: "ios son sürüm 27 sdk"). `ios.enAzSdk` 26 → **27**; `xcode-27` koşucusu bunu verir. Apple'ın alt sınırı hâlâ 26, Nisan 2027'de 27'ye çıkması bekleniyor.
- Altı oyunun iOS iş akışındaki SDK denetimi 27'ye çekildi.
- Uygulamanın çalıştığı en düşük iOS yine **15.0**: SDK sürümüyle ilgisi yok, yükseltilirse oyun eski telefonlara kurulamaz.

## 17 (30 Kasım 2026)
- duzen: bakiye (altın / inci) dik telefonda Profil'in yanında küçük bir rozet (`#bBakiye`, masa-duzen.js Mağaza düğmesindeki sayıları aynalar; dokununca Mağaza açılır). Yatık düzende gizli. Oyuncu kartları biraz daha dar, düğme yazıları 9 px.
## 16 · 30 Kasım 2026

Kullanıcı kararı: "Tüm oyunlar Android ve iOS'un son sürümlerine uyumlu ve uygun hale getirilecek; tüm oyunlara uygula."

- **`yerli.json`** (yeni, kök): Android ve iOS ölçütü tek dosyada — hedef/derleme API 36, en az API 24, Java 21, Gradle 8.14.3, AGP 8.13.0, iOS koşucusu `xcode-27`, en az iOS 26 SDK, en düşük iOS 15.0, Capacitor 8.6.3, Node 22. Gerekçeleri ve kaynakları dosyanın içinde. Tavlalar deposunda aynısı durur.
- **`tools/yerli-denetle.js`** (yeni): bir oyun klasörünü ölçüte göre denetler (package.json, kilit dosyası, iş akışları, depoda duran `android/` ve `ios/`). `npm test` içinde.
- `KURALLAR.md`: "Yerli uygunluk" bölümü.
- Bulunan ve düzeltilenler: üç masa oyununun iOS iş akışı `macos-15` koşucusundaydı (en yeni Xcode 16.4 = iOS 18 SDK), App Store 28 Nisan 2026'dan beri bunu geri çeviriyor → `xcode-27`; iş akışlarına SDK denetimi eklendi; Android 36 SDK kurulum adımı altı oyuna yayıldı; Bizingo'da `npm ci` için kilit dosyası yoktu (derleme ilk adımda düşerdi); Tintema'nın `IPHONEOS_DEPLOYMENT_TARGET` değeri 27.0'dı (oyun yalnız iOS 27 telefonlara kurulurdu) → 15.0.

Uygulandığı yerler: Bizingo, İzkapan, Tintema, Gulbaha, Hapis, Ters Tavla.

## 15 (30 Kasım 2026)
- duzen: dik telefonda tek hat: oyuncu kartları, Kurallar (yarım boy, yalnız simge), Profil, Yeni oyun, Mağaza (simge + yazı), Hediye aynı hatta; oyun adı üstte ince satır. Bakiye üst satırdan kalktı (Yeni oyun penceresinde ve mağazada).
- duzen: Yeni oyun penceresindeki bakiye rozeti her temada koyu yazılı (açık zemin üstünde açık yazı okunmuyordu).

## 14 · 30 Kasım 2026

Kullanıcı kararı: "Üst menü barlarını tavla oyunlarındaki düzene al."

- **duzen** (`ortak-duzen.css`, `masa-duzen.js`): masa oyunlarının üst satırı artık tavlalardaki kuralların kendisidir (tavlalar `kit/gorunum.css` bölüm 0-3, `kit/gorunum.js`). Dik ekranda: [oyuncu kartı: avatar, isim, seviye, puan] [oyunun adı + altın Mağaza] [oyuncu kartı]; altında Kurallar, Profil, Yeni oyun yazılı 3B şerit ve Hediye. `masa-duzen.js` üst şeridi puan kutularının arasına taşır (`.scores.ust`); yatık düzende eski yerine döner.
- Sürüm 9 ve 11'deki dar kutulu, büyük yazılı menü düzeni (bölüm 8) kaldırıldı. Ondan kalan tek kural alt düğmelerin eni (ekranın %90'ı, ortada, dokunma alanı 44 px).
- Masa oyunlarına uyarlama: avatar isimden ayrı çiziliyorsa (Bizingo'da `.bavx`, İzkapan'da kutunun `::before`'u) kart üç sütunlu olur (`.avx`).
- Tavlalardan alınmayanlar: alt araç tuşlarının dar boyu (bölüm 4), tahtadaki oyuncu adları (bölüm 6).
- Yeni sınama: `node test/duzen-test.js` (tavlalar deposu yanındaysa alınan bölümler aynen duruyor mu).
- Tintema aynı düzeni kendi `www/css/app.css` dosyasındaki "Masa düzeni" bölümünde taşır; o da aynı gün güncellendi.

Kurulduğu yerler: Bizingo, İzkapan.

## 13 · 29 Kasım 2026

Kullanıcı kararı: "Bu taşlar ve tahtanın yüzey düzenlemesi çok iyi; bunlardan 6 tane takım yapalım; aynısını diğer oyunlar da alabilsin diye ortak repoya yolla."

- **takim** (yeni modül): 6 takım (Cloisonné, İznik, Kintsugi, Babür, Nordik, Akan). Bir takım aynı temanın tahtası ve taşlarıdır (oyunda varsa piyonu da); tek dokunuşla alınır ve kullanılır. Takım yeni bir ürün değildir, oyunun sattığı parçaların birlikte alınmasıdır: en az iki eksik parça birlikte alınınca %15 düşülür, tek parça eksikse liste fiyatı ödenir, sende olan parçanın parası yeniden alınmaz.
- Modülün taşıdıkları: katalog, mağaza rafı ve alım mantığı (`masa-takim.js`); 12 taş görseli (`img/tas/`), 6 gerçek 3B taş paketi (`glb/tasp/`), 6 tahta dokusu (`img/tahta/`). Dosyalar Bizingo ve İzkapan'da zaten aynı adla duruyordu; artık ortak depodan gelir.
- Oyun yalnız kendi tahta ve taş kimliklerini bağlar (`MasaTakim.kur({ parcalar, sonra })`) ve rafı çizer (`MasaTakim.raf()`). Tahtanın oyuna özel biçimi (üstten görünüş, hücre düzeni) oyunda kalır.
- Yeni sınama: `node test/takim-test.js` (katalog ile dosyalar, fiyat ve alım mantığı).

Kurulduğu yerler: Bizingo (mağazada "Takımlar" sekmesi; tahta ve taşlar), İzkapan (Tahtalar sekmesinin başında ve Öne çıkan'da; tahta, taşlar ve piyon). Tintema'da bu temaların tahtası ve yuvarlak taşı olmadığı için kurulmadı.

## 12 · 29 Kasım 2026

- **cekirdek** (`shell.js`, `lang/*.js` — 48 dil, `kit.css`, `ek.js`), **duzen** (`ortak-duzen.css`): "Sahip olduklarım" sekmesi **"Koleksiyonum"** olarak yeniden adlandırıldı. Kod anahtarı aynı kaldı (`sahip`), yalnız görünen metin değişti; bütün oyunlar bu değişikliği `node kur.js` ile alır.


## 11 · 29 Kasım 2026

- **duzen** (bölüm 8): menü yazıları büyüdü (dikey telefonda 10,5 pikselden 12 piksele; geniş ekranda en çok 18). Oyuncu kutuları biraz daha dar, menüye yer açıldı. Kullanıcı isteği: "Profil, mağaza ve kurallar yazı ile de yazsın; çok küçük kalmışlar."
- Tintema bu düzeni kendi `css/app.css` dosyasında aynı kurallarla taşır (modülü kullanmaz); düzen değişince ona da işlenir.


## 10 · 29 Kasım 2026

Kullanıcı kararı: öteki oyunlarımız oyuncuya "kardeş oyun" diye anılır; ara sıra, sıkmadan kardeş oyun bilgisi verilir ve okuyan 1 inci alır. Tavlalar deposuyla aynı.

- **ag** (`js/alpaybora-network.js`, sürüm 3): kardeş oyun bilgisi. Maç bitince kısa bir bildirim ("Kardeş oyunumuz …", "Oku +1"): en erken 2. maçta, sonra en çok 3 günde bir; okunmadan geçilirse 7 günde bire iner, okununca yeniden 3 gün. "Oku" bilgi kartını açar; kartı açıp 2,5 saniye açık tutan günde bir kez +1 inci alır. Keşfet'teki oyun satırına dokunmak da aynı kartı açar. Kurulu oyun tanıtılmaz; aynı maçta başka bir ağ bildirimi varsa bilgi çıkmaz. Oyun koduna dokunulmaz (dosya bütün oyunlarda aynı).
- **ag**: "Diğer oyunlarımızı kur" → "Kardeş oyunlarımızı kur, inci kazan."; hatırlatma "Kardeş oyunlarımızı denedin mi?" (EN: sister games). Yeni metinler yalnız TR ve EN.
- **cekirdek** (`shell.js`, `lang/en.js`): vitrin başlığı "Kardeş oyunları oyna, inci kazan".

Kurulduğu yerler: Tintema, İzkapan, Bizingo.

## 9 · 29 Kasım 2026

Kullanıcı kararı: "Barları daralt, menüyü ve oyun ismini ortadaki boşluğa yerleştir; isim ve avatarın olduğu yerde seviye yazsın; alttaki düğmeleri enlerinde biraz daralt, dokunmayı engellemeyecek kadar." ve "Profil, mağaza ve kurallar yazı ile de yazsın; çok küçük kalmışlar; ortadaki boşluğa dağılsınlar." **Bundan sonra bütün masa oyunlarında düzen budur** (`KURALLAR.md`, Düzen).

- **duzen** (`ortak-duzen.css`, bölüm 8): dikey ekranın her eninde (önceden yalnız 700 pikselden dar telefonda) tek üst satır: dar oyuncu kutusu, ortada oyunun adı ve menü, dar oyuncu kutusu. Geniş dikey ekranda (katlanır telefon, tablet) eski iki satırlı düzen kalktı.
- Oyuncu kutusu: avatar, taş rengi noktası, puan; altında seviye. İsim yazısı gizlenir.
- Orta: üstte oyunun adı ve Hediye; altta Kurallar, Profil, Yeni oyun, Mağaza simgeli ve yazılı, büyük, boşluğa eşit dağılmış. Mağaza düğmesi bakiyeyi yazının altında gösterir.
- Alt düğmeler: ekranın %90'ı (en çok 620 px), ortada; yükseklik en az 44 px.
- Yan tutulan ekranın düzeni değişmedi.

Kurulduğu yer: İzkapan. Bizingo'nun deposu yok; Tintema bu modülü kullanmıyor (kendi kodu).

## 8 · 29 Kasım 2026

- **seramik**: 3B paket ve 12 üstten görsel, kullanıcının teslim ettiği asıl modellerle değişti (`masa_taslari_3b_seramik.zip`; `oyunlar/masa-oyunlari-3b-tas-istemi.md` istemiyle üretilmiş 12 GLB, her biri 100×25×100, eklentisiz, doğrulamadan geçmiş). Önceki paket bu modellerin tavlalar `uretim/seramik-taslar` hattında koddan yeniden üretilmiş kopyasıydı. Adlar, yollar ve renkler aynı; oyun kodunda değişiklik gerekmez.
- Hazırlık: tavlalar `paketle.py` ile (meshopt + WebP, oyundaki ölçü ve yön). 5. takımda yeşimin gövdesi 6. sürümdeki karara göre #0C4430'a koyulaştırıldı (modelde gövde renk çarpanı, görselde yeşil tonlar); başka bir şey değişmedi.

## 7 · 29 Kasım 2026

Tavlalar deposundaki mağaza ve menü iyileştirmeleri denetlendi; eksik kalan tek parça alındı.

- **cekirdek** (`shell.js`): Oyun Ağı vitrini. Mağazada Öne çıkan ve Keşfet sekmelerinin en üstünde "Diğer oyunları oyna, inci kazan" kartı (ödüller, toplam inci, "Oyunlara bak"). Keşfet sekmesinde oyunun kendi rafları gösterilmez. Tavlalar `kit/shell.js` ile aynı kod.
- **duzen** (`ortak-duzen.css`): vitrin kartının görünümü (tavlalar `gorunum.css` bölüm 7).
- **cekirdek** (`lang/en.js`): beş yeni metnin İngilizcesi.
- Alınmayanlar: dönem vitrini (`kit/donem.js`; her oyun kendi dönem tasarımlarını ister) ve dil paketi (`kit/diller.js`; tavlaların `kur.py` betiği üretir).

Kurulduğu yerler: Bizingo, İzkapan.

## 6 · 29 Kasım 2026

- **seramik** (yeni modül): seramik taşlar ortak depoya girdi; önceden yalnız İzkapan'ın deposundaydı. 12 üstten görsel (`{oyun}/img/seramik/<ad>.webp`) ve 3B paket (`{oyun}/glb/seramik.json`, köşe rengisiz sürüm). Görsel ve renkler tavlalar deposundaki taşlarla aynı (5. takımda koyu yeşim #0C4430). Kaynak ve üretim hattı: tavlalar `uretim/seramik-taslar`.
- İzkapan: `masalar.json` seramik modülünü ister; eski kopyalar (`game/img/tas/izk_tas_sr_*.webp`, `game/glb/c1.json`) kalktı, taş satırları yeni yolları kullanır.

## 5 · 29 Kasım 2026

- **cekirdek**: reklamla bedava inci çekirdeğe taşındı (önceden üç tavla oyununda ayrı kopya). `Kit.eco.cfg.adInci = { n: 3, gun: 3 }` (reklam başına 3 inci, günde 3 kez), `Kit.eco.adInciKalan()`, çarşı satırı `Kit.shell.bedavaInci()` ve `reklam-inci` eylemi. Sayaç eski kayıt alanını (`rec.adInci`) kullanır. Tam sürümde ve reklam yokken görünmez.
- **cekirdek** (`lang/en.js`): "Bedava inci", "Bugün {0} hakkın kaldı", "Reklam izle".
- İzkapan: inci sekmesinde bedava inci satırı (oyunun `game.js`'inde bir satır).

## 4 · 29 Kasım 2026

Bedava inci dengesi (kullanıcı kararı: oyuncu bir yerde rezervini tüketip satın almaya, reklama ya da öteki oyunlarımıza yönelsin). Tavlalar deposundaki çekirdekle aynı.

- **cekirdek** (`economy.js`): galibiyet incisine günlük tavan, `winInciGun: 1`. Günün yalnız ilk galibiyeti inci verir; sonrakiler yalnız akçe. Oyun `GAME.eco.winInciGun` ile değiştirebilir (0: sınırsız).
- **cekirdek** (`shell.js`): sonuç penceresinde sayaç ("Bugünkü galibiyet incisi: 1/1"); "İncin yetmiyor" penceresinde paketlerden önce Oyun Ağı kartı (ödülü alınmamış oyun sayısı ya da günün büyük görevi) ve "Oyunlara bak" düğmesi.
- **cekirdek** (`lang/en.js`): yeni metinlerin İngilizcesi.
- **ag** (`js/alpaybora-network.js`): kurulum ödülü 25 → 40 inci; `firsat()` sorgusu (kalan oyun ve ödüller). Tavla oyunları aynı dosyayı taşır (tavlalar deposuna da işlendi).

## 3 · 29 Kasım 2026

Bütün güncel iyileştirmeler ortak depoda birleşti; İzkapan'da bekleyen dosya kalmadı.

- **cekirdek**: Gulbaha v99 düzeyine çıktı (`core.js`, `economy.js`, `native.js`, `olcum.js`, `shell.js`): `Kit.reklamVar()`, hata kaydı (`js_hata`, Crashlytics), Bedava inci düğmesinin reklam durumuna uyması, v96-v98 düzeltmeleri.
- **cekirdek**: İzkapan'ın kendi eklemeleri ortak sürüme girdi, artık her masa oyununda var: günün bulmacası (`GAME.puzzle`, `GAME.settle`; oyun kendi akışını `GAME.bulmaca` ile verebilir), giriş resmi (`GAME.introArt`), zarsız oyunda mağazada Pul ve Piyon ayrı sekme, Profil'de ad alanı, `urun_al` ölçümü, "Hemen oyna" eylemi çekirdekte.
- **cekirdek**: kullanım verisi için tek dosya, iki davranış. Varsayılan açık rızadır (ikinci oturumda bir kez sorulur, izin yokken hiçbir olay cihazdan çıkmaz); oyunun `config.js` dosyası `OLCUM_RIZA: false` derse baştan açıktır.
- **cekirdek**: çekirdek metinlerinin 48 dildeki çevirisi modüle girdi (`lang/`, Gulbaha v99 + İzkapan'ın bulmaca ve sekme metinleri). Yeni denetim: `node test/dil-test.js` (çekirdekteki her metnin İngilizcesi var mı, yer tutucular doğru mu).
- **cekirdek**: Yeni oyun penceresindeki ad alanının görünümü (`.adin`) çekirdeğe alındı (`ek.css`).
- **duzen**: Gulbaha v96-v99 görünümü (`gorunum.css`) alındı: Kurallar, Profil, Yeni oyun ve Hediye 3B şerit ve yazılı; Mağaza altın ve en belirgin düğme; mağaza penceresinde 3B sekmeler, rozet bakiye, kabarık ürün kartları, altın satın alma düğmeleri; yan tutulan ekranda yazılı düğmeler. Dikey telefonda kutular sabit en, menü ortadaki boşluğu doldurur.
- İzkapan'da çevrimdışı kese (Kulüp üyeliğiyle hesaba aktarma) kalktı; yerine ortak sürümdeki 26 Kasım çevrimdışı kuralları geldi.

Kurulduğu yerler: Bizingo (üç modül, 70 dosya), İzkapan (üç modül, bekleyen yok). Tintema'da değişen dosya yok (yalnız `ag` kurulu, o değişmedi).

## 2 · 29 Kasım 2026

- **duzen**: `MasaDuzen.seviye` oyuncunun kendi seviyesini yazmıyordu (çekirdek `Kit` adını `const` ile tanımlar, `window.Kit` yoktur). Düzeltildi. Kurulduğu yer: Bizingo.

## 1 · 29 Kasım 2026

İlk sürüm. Kurulum betiği (`kur.js`: kur, `--fark`, `--denetle`, `--al`, `--hepsi`) ve üç modül.

- **ag** (Oyun Ağı): Gulbaha v95 sürümü (büyük görev, Hapis) + katalogda Bizingo. Yeni: `gizli` alanı. Gizli oyun katalogda kayıtlıdır ama öteki oyunların listesinde ve yerel sorgularında görünmez (Bizingo, paket kimliği kesinleşene kadar). `ag_yerel.py` aynı kataloğu taşır.
- **cekirdek** (kit, 18 dosya): Gulbaha v95 + masa oyunlarının kancaları (`GAME.shopCats`, `shopTitle`, `shopBack`, `newTop`; `KIT_ADS.interstitial`, `CINTEMANI_*` adları). Yeni: `vip.js` zarsız oyunda zar demez (`GAME.noDice`, İzkapan'dan); `foto.js` önbellek etiketini kendi betik etiketinden alır (dosya her oyunda aynı kalsın diye).
- **duzen**: dikey telefonda tek üst satır, puan kutusunda seviye (`MasaDuzen.seviye`), okunur mağaza sekmeleri (Gulbaha v92-v94'ten).

Kurulduğu yerler: Bizingo (üç modül, 22 dosya, bekleyen yok); İzkapan (ag ve cekirdek'ten 13 dosya, toplam 15; 5 dosya bekliyor); Tintema (ag, 2 dosya).

İzkapan'da bu kurulumla gelenler: Oyun Ağı ikinci sürüm; çekirdeğin `core.js`, `ui.js`, `native.js` dosyaları Gulbaha v95 düzeyine çıktı (iPhone'da ses açma düzeltmesi, ekran yönü ve tam ekran altyapısı, resim paylaşma). Tintema'da: Oyun Ağı ikinci sürüm (büyük görev).

## 7 · 29 Kasım 2026

- **cekirdek** (`shell.js`, `lang/*.js` — 48 dil, `kit.css`, `ek.js`), **duzen** (`ortak-duzen.css`): "Sahip olduklarım" sekmesi **"Koleksiyonum"** olarak yeniden adlandırıldı. Kod anahtarı aynı kaldı (`sahip`), yalnız görünen metin değişti; bütün oyunlar bu değişikliği `node kur.js` ile alır.
