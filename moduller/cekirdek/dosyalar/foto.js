// Ekran görüntüsü: oyuncu her oyunda o anki ekranı resim olarak kaydeder ya da paylaşır.
// Her şey cihazda olur: sunucu yok, depolama yok, ücret yok. Resim kitaplığı (kit/vendor/html-to-image.js, MIT) yalnız ilk kullanımda yüklenir.
// Uygulamada isteğe bağlı: window.KIT_SAVEIMG(dataUrl, dosyaAdi) -> Promise  (ör. Capacitor Filesystem + Share ile galeriye kaydetme/paylaşma)
(function () {
  'use strict';
  // Önbellek etiketi bu betiğin kendi etiketinden alınır: dosya her oyunda aynı kalır (ortak depo), sürüm numarası oyunun index.html dosyasında durur.
  const LIB = 'kit/vendor/html-to-image.js?v=' + ((document.currentScript && (/[?&]v=([^&]+)/.exec(document.currentScript.src) || [])[1]) || '1');
  let loading = null, busy = false, last = null;
  const load = () => window.htmlToImage ? Promise.resolve() : loading || (loading = new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = LIB; s.onload = ok; s.onerror = () => { loading = null; no(); }; document.head.appendChild(s);
  }));
  const SKIP = ['ov', 'toast', 'cine', 'adband'];
  const pad = n => (n < 10 ? '0' : '') + n;
  const fileName = () => { const d = new Date(); return ((window.GAMECFG && GAMECFG.id) || 'oyun') + '-' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()) + '.png'; };

  // Ekranın altına oyunun adı ve tarih yazılı ince bir şerit eklenir (paylaşılan resim oyunu tanıtır).
  function stamp(src) {
    return new Promise((ok, no) => {
      const im = new Image();
      im.onload = () => {
        const h = Math.round(Math.max(28, im.height * 0.045)), c = document.createElement('canvas');
        c.width = im.width; c.height = im.height + h;
        const x = c.getContext('2d'), cs = getComputedStyle(document.body);
        x.drawImage(im, 0, 0);
        x.fillStyle = 'rgba(20,14,18,.92)'; x.fillRect(0, im.height, c.width, h);
        x.fillStyle = '#f3d98a'; x.font = '700 ' + Math.round(h * 0.5) + 'px ' + (cs.fontFamily || 'sans-serif'); x.textBaseline = 'middle';
        x.fillText(GAME.name, Math.round(h * 0.5), im.height + h / 2);
        x.fillStyle = 'rgba(255,255,255,.7)'; x.font = Math.round(h * 0.4) + 'px ' + (cs.fontFamily || 'sans-serif'); x.textAlign = 'right';
        x.fillText(new Date().toLocaleDateString(document.documentElement.lang || undefined), c.width - Math.round(h * 0.5), im.height + h / 2);
        ok(c.toDataURL('image/png'));
      };
      im.onerror = no; im.src = src;
    });
  }

  // SVG parçalarının sınıflardan gelen renkleri resme taşınmaz; çekimden önce o anki değerler öğenin kendisine yazılır, sonra eski hâline döner.
  const SVGP = ['fill', 'stroke', 'fill-opacity', 'stroke-opacity', 'opacity', 'stroke-width', 'stop-color', 'stop-opacity', 'filter', 'mask', 'clip-path', 'visibility', 'display'];
  function inlineSvg() {
    const undo = [], base = location.href.split('#')[0] + '#';
    document.querySelectorAll('svg, svg *').forEach(e => {
      if (e.closest('#ov')) return;
      const cs = getComputedStyle(e), old = e.getAttribute('style');
      let add = '';
      SVGP.forEach(k => { let v = cs.getPropertyValue(k); if (!v) return; v = v.split(base).join('#'); add += k + ':' + v + ';'; });
      undo.push([e, old]); e.setAttribute('style', (old ? old + ';' : '') + add);
    });
    return () => undo.forEach(([e, o]) => { if (o === null) e.removeAttribute('style'); else e.setAttribute('style', o); });
  }
  async function capture() {
    await load();
    const b = document.body, bg = getComputedStyle(b).backgroundColor;
    const undo = inlineSvg();
    let raw;
    try {
    raw = await htmlToImage.toPng(b, {
      width: innerWidth, height: innerHeight, pixelRatio: Math.min(2, devicePixelRatio || 1),
      backgroundColor: bg && bg !== 'rgba(0, 0, 0, 0)' ? bg : '#1b1418',
      style: { margin: '0' },
      filter: n => !(n.id && SKIP.indexOf(n.id) >= 0) && !(n.tagName === 'SCRIPT')
    });
    } finally { undo(); }
    return stamp(raw);
  }
  const toBlob = url => fetch(url).then(r => r.blob());

  Kit.foto = async function () {
    if (busy) return; busy = true;
    try {
      last = { url: await capture(), name: fileName() };
      Kit.sfx && Kit.sfx('take');
      const canFile = !!window.KIT_SAVEIMG || (navigator.canShare && navigator.canShare({ files: [new File([new Blob()], 'a.png', { type: 'image/png' })] }));
      Kit.openDlg('<h2 id="dlgT">' + tx('Ekran görüntüsü') + '</h2><img class="fotoprev" alt="' + tx('Ekran görüntüsü') + '" src="' + last.url + '">'
        + '<p class="note">' + (canFile ? tx('Galerine kaydedebilir ya da arkadaşlarınla paylaşabilirsin.') : tx('Kaydet düğmesi resmi indirir. Olmazsa resme basılı tut ve kaydet.')) + '</p>'
        + '<div class="foot"><button class="btn" data-act="kapat" type="button">' + tx('Kapat') + '</button>'
        + '<button class="btn" data-act="foto-kaydet" type="button">' + tx('Kaydet') + '</button>'
        + (canFile ? '<button class="btn pri" data-act="foto-paylas" type="button" data-focus>' + tx('Paylaş') + '</button>' : '') + '</div>', 'foto');
    } catch (e) { Kit.toast(tx('Ekran görüntüsü alınamadı.')); }
    busy = false;
  };
  Kit.on('foto-kaydet', async () => {
    if (!last) return;
    if (window.KIT_SAVEIMG) { try { await KIT_SAVEIMG(last.url, last.name); Kit.toast(tx('Kaydedildi.')); } catch (e) { Kit.toast(tx('Ekran görüntüsü alınamadı.')); } return; }
    const a = document.createElement('a'); a.href = last.url; a.download = last.name; document.body.appendChild(a); a.click(); a.remove();
  });
  Kit.on('foto-paylas', async () => {
    if (!last) return;
    if (window.KIT_SAVEIMG) { try { await KIT_SAVEIMG(last.url, last.name, true); } catch (e) {} return; }
    try { const f = new File([await toBlob(last.url)], last.name, { type: 'image/png' }); await navigator.share({ files: [f], text: GAME.name }); }
    catch (e) { if (!e || e.name !== 'AbortError') Kit.toast(tx('Paylaşılamadı; Kaydet ile indirebilirsin.')); }
  });
  function init() {
    const btn = document.getElementById('bFoto'); if (!btn) return;
    const l = tx('Ekran görüntüsü'); btn.setAttribute('aria-label', l); btn.title = l;
    btn.addEventListener('click', () => Kit.foto());
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
