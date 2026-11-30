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
    // Oyuncu kartları üst bantta, oyunun adıyla aynı hatta (kullanıcı, 30 Kasım 2026: "Alpaybora ve yapay zekayı üst banda al;
    // alttakileri enine genişlet"): dik ekranda ad .scores'un içine, kartların arasına taşınır; düğmeler alttaki satırda bütün eni kullanır.
    const mk = document.querySelector('.top .mark, .scores > .mark');
    if (mk) {
      if (dar && mk.parentNode !== sc) { sc.insertBefore(mk, top); }
      else if (!dar && mk.parentNode === sc) { top.insertBefore(mk, top.firstChild); }
    }
    bakiyeKur();
    if (typeof Kit !== 'undefined' && Kit.fitTop) Kit.fitTop();
  }
  // Bakiye Profil'in yanında (kullanıcı, 30 Kasım 2026: "profil sekmesinin yanına yazabilirsin"): Mağaza düğmesindeki sayıların aynası; dokununca Mağaza açılır.
  // Bütün tahtalarda 3B hava katmanı (ışık, toz): sahne yeniden çizilse de yerinde kalır; dokunmaya engel olmaz.
  function havaKur() {
    const st = document.getElementById('stage'); if (!st || st.querySelector(':scope > .hava')) return;
    const h = document.createElement('i'); h.className = 'hava'; h.setAttribute('aria-hidden', 'true'); st.appendChild(h);
  }
  let bakGoz = null;
  function bakiyeKur() {
    const top = document.querySelector('.top'), pr = document.getElementById('bProfile'), sh = document.getElementById('bShop');
    if (!top || !pr || !sh) return;
    let b = document.getElementById('bBakiye');
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'bBakiye'; b.className = 'bakiye';
      b.innerHTML = '<span><i class="akce"></i><b class="ba"></b></span><span><i class="inci"></i><b class="bi"></b></span>';
      b.addEventListener('click', () => sh.click());
      pr.insertAdjacentElement('afterend', b);
    }
    const yaz = () => {
      const a = document.getElementById('akceN'), i = document.getElementById('inciN');
      const ba = b.querySelector('.ba'), bi = b.querySelector('.bi');
      if (a && ba.textContent !== a.textContent) ba.textContent = a.textContent;
      if (i && bi.textContent !== i.textContent) bi.textContent = i.textContent;
      b.setAttribute('aria-label', (sh.getAttribute('aria-label') || '') + ': ' + ba.textContent + ', ' + bi.textContent);
    };
    yaz();
    if (!bakGoz && window.MutationObserver) { bakGoz = new MutationObserver(yaz); bakGoz.observe(sh, { subtree: true, childList: true, characterData: true }); }
  }
  const kir = ustKur;
  if (MQ) { if (MQ.addEventListener) MQ.addEventListener('change', ustKur); else if (MQ.addListener) MQ.addListener(ustKur); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ustKur); else ustKur();
  setTimeout(ustKur, 300);   // oyun üst şeridi kurduktan sonra bir kez daha
  window.MasaDuzen = {
    ustKur,
    seviye(G) {
      kir(); havaKur(); if (!G || !G.players) return;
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
