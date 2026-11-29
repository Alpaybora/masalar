# Değişiklikler

## 2 · 29 Kasım 2026

- **duzen**: `MasaDuzen.seviye` oyuncunun kendi seviyesini yazmıyordu (çekirdek `Kit` adını `const` ile tanımlar, `window.Kit` yoktur). Düzeltildi. Kurulduğu yer: Bizingo.

## 1 · 29 Kasım 2026

İlk sürüm. Kurulum betiği (`kur.js`: kur, `--fark`, `--denetle`, `--al`, `--hepsi`) ve üç modül.

- **ag** (Oyun Ağı): Gulbaha v95 sürümü (büyük görev, Hapis) + katalogda Bizingo. Yeni: `gizli` alanı. Gizli oyun katalogda kayıtlıdır ama öteki oyunların listesinde ve yerel sorgularında görünmez (Bizingo, paket kimliği kesinleşene kadar). `ag_yerel.py` aynı kataloğu taşır.
- **cekirdek** (kit, 18 dosya): Gulbaha v95 + masa oyunlarının kancaları (`GAME.shopCats`, `shopTitle`, `shopBack`, `newTop`; `KIT_ADS.interstitial`, `CINTEMANI_*` adları). Yeni: `vip.js` zarsız oyunda zar demez (`GAME.noDice`, İzkapan'dan); `foto.js` önbellek etiketini kendi betik etiketinden alır (dosya her oyunda aynı kalsın diye).
- **duzen**: dikey telefonda tek üst satır, puan kutusunda seviye (`MasaDuzen.seviye`), okunur mağaza sekmeleri (Gulbaha v92-v94'ten).

Kurulduğu yerler: Bizingo (üç modül, 22 dosya, bekleyen yok); İzkapan (ag ve cekirdek'ten 13 dosya, toplam 15; 5 dosya bekliyor); Tintema (ag, 2 dosya).

İzkapan'da bu kurulumla gelenler: Oyun Ağı ikinci sürüm; çekirdeğin `core.js`, `ui.js`, `native.js` dosyaları Gulbaha v95 düzeyine çıktı (iPhone'da ses açma düzeltmesi, ekran yönü ve tam ekran altyapısı, resim paylaşma). Tintema'da: Oyun Ağı ikinci sürüm (büyük görev).
