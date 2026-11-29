# masalar: masa oyunlarının ortak deposu

Bu depo Alpaybora'nın masa oyunlarında (Tintema, İzkapan, Bizingo ve sonrakiler) ortak kullanılan dosyaları ve onları oyunlara kuran betiği tutar.

- Çalışma kuralı `KURALLAR.md` içindedir; her işten önce oku. Özeti: geliştirme önce buraya girer, oyuna `node kur.js <oyun klasörü>` ile kurulur, sonra `oyunlar.json` içindeki bütün oyunlara uygulanır.
- Bir oyunun deposunda `masalar.kilit.json` varsa, orada adı geçen dosyalar buradan gelir: o dosyaları oyunun içinde düzenleme. Değişikliği burada yap ya da `--al` ile buraya taşı.
- Her değişiklikte `SURUM` artar, `DEGISIKLIKLER.md` yazılır, `node test/kur-test.js` koşulur.
- Yeni metinler yalnız Türkçe ve İngilizce yazılır; öteki diller en sona kalır.
- Derleme yalnız gönderim iletisinde `[derle]` varsa çalışır (oyun depolarında).
