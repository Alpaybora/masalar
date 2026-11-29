// ============================================================
// Alpaybora Oyun Ağı — alpaybora-network.js  v1
// Her Alpaybora oyununa eklenir.
// Bağımlılık yok; tek başına çalışır.
// ============================================================

(function (G) {
  'use strict';

  // ── Oyun kataloğu (her oyun güncellendiğinde buraya eklenir) ──
  const OYUNLAR = [
    { id: 'tintema',  ad: 'Tintema',  paket: 'com.alpaybora.tintema',  store: 'https://play.google.com/store/apps/details?id=com.alpaybora.tintema',  ikon: '♟' },
    { id: 'izkapan',  ad: 'İzkapan',  paket: 'com.alpaybora.izkapan',  store: 'https://play.google.com/store/apps/details?id=com.alpaybora.izkapan',  ikon: '🎯' },
    // yeni oyun eklenince buraya satır ekle
  ];

  // ── Ayarlar ─────────────────────────────────────────────────
  const CFG = {
    buOyun:         'tintema',    // ← her oyunda değiştirilecek tek satır
    hatirlat:       [3, 10, 30], // kaç oyun sonra ağ hatırlatması çıksın
    kesifOdul:      25,          // yeni oyun keşfedince inci
    oynakOdul:      5,           // çapraz günlük görev inci ödülü
    depoKey:        'alpayboraNet',
  };

  // ── Kalıcı depo ─────────────────────────────────────────────
  function yukle() {
    try { return JSON.parse(localStorage.getItem(CFG.depoKey) || '{}'); } catch (e) { return {}; }
  }
  function kaydet(d) {
    try { localStorage.setItem(CFG.depoKey, JSON.stringify(d)); } catch (e) {}
  }

  // ── Yardımcılar ─────────────────────────────────────────────
  function bugun() {
    const n = new Date(); return n.getFullYear() * 10000 + (n.getMonth() + 1) * 100 + n.getDate();
  }
  function digerOyunlar() {
    return OYUNLAR.filter(o => o.id !== CFG.buOyun);
  }

  // ── Keşfet-Kazan: diğer oyunu ilk kez aç → inci ───────────
  function oyunKesifKaydet(oyunId) {
    const d = yukle();
    if (!d.kesif) d.kesif = {};
    if (d.kesif[oyunId]) return false;    // zaten keşfedilmiş
    d.kesif[oyunId] = bugun();
    kaydet(d);
    return true;  // ilk kez → ödül ver
  }

  // ── Oyna-Kazan: bu oyunda oynandığını diğer oyunlara bildir ─
  function oyunOynandi(toplamOyun) {
    const d = yukle();
    if (!d.oyna) d.oyna = {};
    if (!d.oyna[CFG.buOyun]) d.oyna[CFG.buOyun] = {};
    d.oyna[CFG.buOyun].toplam = toplamOyun;
    d.oyna[CFG.buOyun].gun = bugun();
    kaydet(d);
  }

  // ── Çapraz Görev: birden fazla oyunda günlük oyna ───────────
  // Döner: { tamam: bool, eksikler: ['İzkapan', ...] }
  function caprazGorevDurum() {
    const d = yukle();
    const bg = bugun();
    const oyunlandi = OYUNLAR.filter(o => {
      const k = d.oyna && d.oyna[o.id];
      return k && k.gun === bg && (k.gunluk || 0) >= 1;
    });
    const tamam = oyunlandi.length >= 2;
    const eksikler = OYUNLAR.filter(o => !oyunlandi.find(x => x.id === o.id)).map(o => o.ad);
    return { tamam, oyunlandi: oyunlandi.length, eksikler };
  }

  // Günlük oynandı sayacını artır (her maç sonunda çağrılır)
  function gunlukOynandi() {
    const d = yukle();
    if (!d.oyna) d.oyna = {};
    if (!d.oyna[CFG.buOyun]) d.oyna[CFG.buOyun] = {};
    const bg = bugun();
    if (d.oyna[CFG.buOyun].gun !== bg) d.oyna[CFG.buOyun].gunluk = 0;
    d.oyna[CFG.buOyun].gunluk = (d.oyna[CFG.buOyun].gunluk || 0) + 1;
    d.oyna[CFG.buOyun].gun = bg;
    kaydet(d);
  }

  // ── Hatırlatma: N. oyunda ağı tanıt ─────────────────────────
  function hatirlat(toplamOyun, cb) {
    if (CFG.hatirlat.indexOf(toplamOyun) < 0) return false;
    const d = yukle();
    if (d.hatirGun === bugun()) return false;   // günde bir kez
    d.hatirGun = bugun();
    kaydet(d);
    cb && cb();
    return true;
  }

  // ── Keşfet UI: diğer oyunları listele ───────────────────────
  function kesifHtml(inciEkleCb) {
    const d = yukle();
    return digerOyunlar().map(o => {
      const kesfedildi = !!(d.kesif && d.kesif[o.id]);
      return '<div class="an-oyun">'
        + '<span class="an-ikon">' + o.ikon + '</span>'
        + '<span class="an-ad">' + o.ad + '</span>'
        + (kesfedildi
          ? '<span class="an-tamam">✓ Keşfedildi</span>'
          : '<button class="btn sm an-indir" data-id="' + o.id + '" data-store="' + o.store + '">'
            + 'İndir +' + CFG.kesifOdul + ' ✦' + '</button>'
        )
        + '</div>';
    }).join('');
  }

  // ── Hatırlatma mesaj metinleri ───────────────────────────────
  const HATIRLAT_MESAJLAR = [
    'Alpaybora\'nın diğer oyunlarını keşfet, inci kazan!',
    'İzkapan\'ı oynadın mı? Her iki oyunu da oynayan bugün bonus inci kazanıyor!',
    'Alpaybora Oyun Ağı: birden fazla oyunu oynayanlara ekstra ödüller!',
  ];
  function hatirlat_mesaj() {
    const i = Math.floor(Math.random() * HATIRLAT_MESAJLAR.length);
    return HATIRLAT_MESAJLAR[i];
  }

  // ── Dışa açılan API ─────────────────────────────────────────
  G.AlpayboraNetwork = {
    // Başlangıçta bir kez çağrılır; oyun ID'si bu oyun mı diye kontrol eder
    init(oyunId) {
      if (oyunId) CFG.buOyun = oyunId;
    },
    // Maç bitiminde çağrılır (progress.games gibi toplam)
    maSonrasi(toplamOyun, inciEkleCb, hatirlatCb) {
      gunlukOynandi();
      oyunOynandi(toplamOyun);
      hatirlat(toplamOyun, () => {
        hatirlatCb && hatirlatCb(hatirlat_mesaj(), kesifHtml(inciEkleCb));
      });
    },
    // Keşfet butonuna basılınca çağrılır
    kesifTikla(oyunId, inciEkleCb) {
      const yeni = oyunKesifKaydet(oyunId);
      if (yeni && inciEkleCb) inciEkleCb(CFG.kesifOdul);
      return yeni;
    },
    // Çapraz görev durumu
    caprazGorev: caprazGorevDurum,
    // Çapraz görev ödülü miktarı (harici kullanım için)
    caprazOdul: CFG.oynakOdul,
    // Keşfet sekmesi HTML'i
    kesifHtml,
    // Hızlı erişim
    oyunlar: OYUNLAR,
    buOyun: () => CFG.buOyun,
  };

})(window);
