'use strict';
// MASALAR · ortak düzen (modül: duzen). Bu dosya ortak depodan gelir (github.com/Alpaybora/masalar); oyunun içinde düzenlenmez.
// MasaDuzen.seviye(G): puan kutularına seviyeyi yazar (üst satırda orta yazı gizlidir, seviye kutuda ismin altında görünür).
// Oyuncu için açtığı en yüksek seviye, yapay zeka için bu maçın seviyesi (alıştırmada "Alıştırma"). İki kişilikte ve çevrimiçi rakipte boş kalır.
// Oyun her çizimde çağırır: render(G) { MasaDuzen.seviye(G); ... }
(function () {
  const cevir = (s, a) => (typeof tx === 'function' ? tx(s, a) : String(s).replace('{0}', a));
  // Üst şerit tavlalardaki düzende (kullanıcı, 30 Kasım 2026): dik ekranda üst şerit (oyun adı, Mağaza, Kurallar, Profil, Yeni oyun, Hediye)
  // iki puan kutusunun arasına taşınır (.scores.ust); yan sütunlu yatık düzende eski yerine döner. Tavlalar kit/gorunum.js ile aynı mantık.
  const MQ = window.matchMedia ? matchMedia('not all and (min-aspect-ratio: 4/3) and (min-width: 540px)') : null;   // kit.css'teki yan sütun eşiği
  function ustKur() {
    const sc = document.querySelector('.scores'), top = document.querySelector('.top'), app = document.querySelector('.app');
    if (!sc || !top || !app) return;
    if (!top.querySelector('.kir')) { const k = document.createElement('i'); k.className = 'kir'; k.setAttribute('aria-hidden', 'true'); top.appendChild(k); }
    const c1 = document.getElementById('mid') || document.getElementById('chip1') || null, dar = !!(MQ && MQ.matches);
    if (dar && top.parentNode !== sc) { sc.insertBefore(top, c1); sc.classList.add('ust'); }
    else if (!dar && top.parentNode === sc) { app.insertBefore(top, sc); sc.classList.remove('ust'); }
    if (typeof Kit !== 'undefined' && Kit.fitTop) Kit.fitTop();
  }
  const kir = ustKur;
  if (MQ) { if (MQ.addEventListener) MQ.addEventListener('change', ustKur); else if (MQ.addListener) MQ.addListener(ustKur); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ustKur); else ustKur();
  setTimeout(ustKur, 300);   // oyun üst şeridi kurduktan sonra bir kez daha
  window.MasaDuzen = {
    ustKur,
    seviye(G) {
      kir(); if (!G || !G.players) return;
      const sv = n => cevir('Seviye <b>{0}</b> · ', n).replace(/\s*·\s*$/, ''), eco = typeof Kit !== 'undefined' && Kit.eco && Kit.eco.p;   // Kit const ile tanımlıdır: window.Kit yoktur
      [0, 1].forEach(k => {
        const c = document.getElementById('chip' + k), sc = c && c.querySelector('.sc'); if (!sc) return;
        // avatar isimden ayrı çiziliyorsa (Bizingo'da .bavx öğesi, İzkapan'da kutunun ::before'u) kart üç sütunlu olur
        let once = false; try { const b = getComputedStyle(c, '::before'); once = !!b && b.content !== 'none' && b.content !== 'normal' && b.content !== ''; } catch (e) {}
        c.classList.toggle('avx', once || !!c.querySelector('.bavx'));
        let lv = c.querySelector('.lv'); if (!lv) { lv = document.createElement('span'); lv.className = 'lv'; c.insertBefore(lv, sc); }
        const p = G.players[k];
        const h = !p || G.mode === 'local' ? '' : p.type === 'ai' ? (G.k ? sv(G.k) : cevir('<b>Alıştırma</b>')) : (G.mode !== 'online' || k === G.me) && eco ? sv(eco.kmax || 1) : '';
        if (lv.innerHTML !== h) lv.innerHTML = h;
      });
    }
  };
})();
