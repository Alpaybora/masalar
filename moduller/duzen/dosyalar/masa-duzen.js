'use strict';
// MASALAR · ortak düzen (modül: duzen). Bu dosya ortak depodan gelir (github.com/Alpaybora/masalar); oyunun içinde düzenlenmez.
// MasaDuzen.seviye(G): puan kutularına seviyeyi yazar (ortak-duzen.css dikey telefonda orta yazıyı gizler, seviye kutuda görünür).
// Oyuncu için açtığı en yüksek seviye, yapay zeka için bu maçın seviyesi (alıştırmada "Alıştırma"). İki kişilikte ve çevrimiçi rakipte boş kalır.
// Oyun her çizimde çağırır: render(G) { MasaDuzen.seviye(G); ... }
(function () {
  const cevir = (s, a) => (typeof tx === 'function' ? tx(s, a) : String(s).replace('{0}', a));
  // Üst menüye satır kırıcı: dikey telefonda oyun adı ve Mağaza üst sırada, yazılı düğmeler alt sırada durur (ortak-duzen.css, .top .kir).
  const kir = () => { const t = document.querySelector('.top'); if (t && !t.querySelector('.kir')) { const k = document.createElement('i'); k.className = 'kir'; k.setAttribute('aria-hidden', 'true'); t.appendChild(k); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kir); else kir();
  window.MasaDuzen = {
    seviye(G) {
      kir(); if (!G || !G.players) return;
      const sv = n => cevir('Seviye <b>{0}</b> · ', n).replace(/\s*·\s*$/, ''), eco = typeof Kit !== 'undefined' && Kit.eco && Kit.eco.p;   // Kit const ile tanımlıdır: window.Kit yoktur
      [0, 1].forEach(k => {
        const c = document.getElementById('chip' + k), sc = c && c.querySelector('.sc'); if (!sc) return;
        let lv = c.querySelector('.lv'); if (!lv) { lv = document.createElement('span'); lv.className = 'lv'; c.insertBefore(lv, sc); }
        const p = G.players[k];
        const h = !p || G.mode === 'local' ? '' : p.type === 'ai' ? (G.k ? sv(G.k) : cevir('<b>Alıştırma</b>')) : (G.mode !== 'online' || k === G.me) && eco ? sv(eco.kmax || 1) : '';
        if (lv.innerHTML !== h) lv.innerHTML = h;
      });
    }
  };
})();
