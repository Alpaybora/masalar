'use strict';
// Oyun Çekirdeği · kabuk. Bir oyunun kural ve tahta dışındaki her şeyini yürütür:
// açılış, yeni oyun penceresi (alıştırma, lig, seviye, giriş ücreti, kilit), oyun akışı (rakip turu, hamle süresi),
// oyun sonu (ödül, seri, teselli, reklam teklifi, rütbe, kilit açma), çarşı, profil, kurallar, kısa tur, kayıt ve geri yükleme.
// Oyun kendini window.GAME nesnesiyle tanıtır; sözleşme OYUN-EKLEME.md dosyasındadır.
(function () {
  const $ = Kit.$, E = Kit.eco, T = Kit.timer, fmt = Kit.fmt, esc = Kit.esc, CFG = Kit.cfg;
  const GAME = window.GAME;
  const S = Kit.shell = { G: null, opts: Object.assign({ mode: 'ai', k: 1, lig: 0, train: false }, Kit.store.get('secim', {})), note: '', warn: '', more: false };
  const AI_NAME = { kolay: tx('acemi'), normal: tx('dengeli'), zor: tx('usta') };
  const coin = (cls, n) => '<span class="cost"><i class="' + cls + '"></i> ' + (cls === 'inci' ? E.ip(n) : n) + '</span>';   // E.ip: VIP indirimi (kit/vip.js)
  const saveOpts = () => Kit.store.set('secim', S.opts);
  const ligOf = k => GAME.stages[k].lig;
  // Türkçe hal ekleri (Seviye 3'te, Seviye 2'yi); başka dillerde boş.
  const SUF = { loc: ['', "'de", "'de", "'te", "'te", "'te", "'da", "'de", "'de", "'da"], acc: ['', "'i", "'yi", "'ü", "'ü", "'i", "'yı", "'yi", "'i", "'u"],
    loc10: ['', "'da", "'de", "'da", "'ta", "'de", "'ta", "'te", "'de", "'da"], acc10: ['', "'u", "'yi", "'u", "'ı", "'yi", "'ı", "'i", "'i", "'ı"] };
  const suf = (kind, n) => I18N.lang !== 'tr' ? '' : n % 10 ? SUF[kind][n % 10] : SUF[kind + '10'][Math.floor(n / 10) % 10];

  // ---------- Oyunun kullandığı işlevler ----------
  S.me = () => (S.G.mode === 'ai' ? 0 : S.G.mode === 'online' ? S.G.me : GAME.seat(S.G));                 // ekrandaki oyuncu
  S.myTurn = () => !!S.G && !S.G.netOver && !GAME.over(S.G) && S.G.players[GAME.seat(S.G)].type === 'human';
  S.say = (note, warn) => { S.note = note || ''; S.warn = warn || ''; };
  // İnci harcar; yetmezse çarşıyı açar. Dönen değer harcandı mı.
  S.pay = n => { if (E.spend(n)) return true; showEksik(n); return false; };
  const ICON = {
    shop: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 8h14l-1.2 12H6.2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 10V7a3 3 0 0 1 6 0v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    hint: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>',
    undo: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7H5V3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5.5 7.5A8 8 0 1 1 4 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    emote: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="9" cy="10" r="1.2" fill="currentColor"/><circle cx="15" cy="10" r="1.2" fill="currentColor"/><path d="M8.5 14.2c1.8 2.2 5.2 2.2 7 0" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    cam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l1.6-2.4h6.8L17 8h3v11H4z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><circle cx="12" cy="13.2" r="3.3" fill="none" stroke="currentColor" stroke-width="1.9"/></svg>',
    learn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 9.5 12 5l9.5 4.5L12 14z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/><path d="M6.5 11.5V16c3 2.2 8 2.2 11 0v-4.5M21.5 9.5V15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    gift: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="9" width="16" height="11" rx="1.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 9h18M12 9v11" stroke="currentColor" stroke-width="2"/><path d="M12 9c-1.5-3-5-4-5-1.6C7 9 12 9 12 9zM12 9c1.5-3 5-4 5-1.6C17 9 12 9 12 9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>'
  };
  // ---------- Oyuncu adı ----------
  // Yeni oyun penceresinde görünür alan: yapay zekaya karşı "Adın", aynı telefonda iki kişide iki ad. Ad yalnız cihazda kalır (sunucuya gitmez).
  // Girişte temizlenir: denetim karakterleri, < > & tırnaklar, ters tırnak ve ters bölü atılır, boşluklar teke iner, en çok 16 harf. Boşsa varsayılan ad döner.
  Kit.adTemiz = v => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>&"'`\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16);
  const adMy = () => Kit.adTemiz((E.p.rec || {}).myName);
  function adAlani(o) {
    const f = (id, lab, val, ph) => '<div class="fld"><label for="' + id + '">' + lab + '</label><input class="adin" id="' + id + '" type="text" maxlength="16" autocomplete="off" spellcheck="false" data-change="ad" data-val="' + id + '" value="' + esc(val) + '" placeholder="' + esc(ph) + '" aria-label="' + esc(lab) + '"></div>';
    return o.mode === 'ai' ? f('dAd1', tx('Adın'), adMy(), tx('Sen')) : f('dAd1', tx('1. oyuncunun adı'), adMy(), tx('1. Oyuncu')) + f('dAd2', tx('2. oyuncunun adı'), Kit.adTemiz(o.ad2), tx('2. Oyuncu'));
  }
  Kit.on('ad', inp => {
    const v = Kit.adTemiz(inp.value); inp.value = v;
    if (inp.dataset.val === 'dAd2') { S.opts.ad2 = v; saveOpts(); } else { E.p.rec = E.p.rec || {}; if (v) E.p.rec.myName = v; else delete E.p.rec.myName; E.save(); }
    const G = S.G; if (G && !GAME.over(G) && G.players && G.mode !== 'online') { const def = G.mode === 'ai' ? tx('Sen') : tx('1. Oyuncu'), def2 = tx('2. Oyuncu'); if (inp.dataset.val === 'dAd2') { if (G.mode === 'local') G.players[1].name = v || def2; } else G.players[0].name = v || def; S.render(); }
  });
  S.render = function () {
    const G = S.G; if (!G) return;
    G.players.forEach((p, k) => { const c = $('#chip' + k); c.querySelector('.nm').textContent = p.name; c.querySelector('.sc').textContent = p.score; c.classList.toggle('turn', !GAME.over(G) && GAME.seat(G) === k); });
    $('#mid').innerHTML = G.mode === 'online' ? tx('<b>Çevrimiçi</b>') : G.k ? tx('Seviye <b>{0}</b> · ', G.k) + esc(GAME.stages[G.k].name) : G.puz ? tx('<b>Günün bulmacası</b>') : tx('<b>Alıştırma</b>');
    GAME.render(G, S);
    $('#status span').innerHTML = S.warn ? '<b class="warn">' + S.warn + '</b>' : (S.note ? S.note + ' ' : '') + GAME.status(G, S);
    const acts = G.mode === 'online' ? [] : GAME.actions ? GAME.actions(G, S) : [];
    const fotoB = Kit.foto ? '<button class="btn tab" data-act="foto" type="button" title="' + tx('Ekran görüntüsü') + '" aria-label="' + tx('Ekran görüntüsü') + '">' + ICON.cam + '<span>' + tx('Fotoğraf') + '</span></button>' : '';   // ekran görüntüsü her oyunda (kit/foto.js)
    $('#actions').innerHTML = (G.mode === 'online' && !G.netOver ? '<button class="btn" data-act="net-cekil" type="button">' + tx('Çekil') + '</button>' : '') + acts.map(a => '<button class="btn' + (a.pri ? ' pri' : '') + (a.icon ? ' tab' : '') + '" data-game="' + a.id + '" type="button"' + (a.icon ? ' title="' + a.label + '"' : '') + (a.disabled ? ' disabled' : '') + '>' + (a.icon ? (ICON[a.icon] || a.icon) + '<span>' : '') + a.label + (a.cost && !E.p.full ? coin('inci', a.cost) : '') + (a.icon ? '</span>' : '') + '</button>').join('') + fotoB;
    const ab = $('#adband'); if (ab) ab.hidden = !!(E.p.full || E.p.noAds || CFG.NO_ADS || !Kit.reklamVar() || (Kit.vip && Kit.vip.on()));   // VIP üyeye reklam kuşağı yok
    syncTimer(); saveGame();
  };
  $('#actions').addEventListener('click', e => { if (e.target.closest('[data-act="net-cekil"]')) { netResign(); return; } if (e.target.closest('[data-act="foto"]')) { Kit.foto(); return; } const b = e.target.closest('[data-game]'); if (b && !b.disabled && S.G) { GAME.act(b.dataset.game, S.G, S); } });
  // İnsan hamlesinden sonra oyun bunu çağırır: oyun bittiyse sonuca, sıra rakipteyse rakibe geçer.
  S.proceed = function () {
    const G = S.G;
    if (GAME.over(G)) { T.stop(); Kit.later(endFlow, 900); return; }
    if (G.players[GAME.seat(G)].type === 'ai') Kit.later(aiTurn, 850);
  };
  S.moved = function () {
    const G = S.G;
    if (G.mode === 'online') { S.render(); Kit.net.send({ t: 'move', m: GAME.netLast ? GAME.netLast(G) : { f: G.last.f, t: G.last.t } }); return; }   // sonucu sunucu bildirir
    S.render(); S.proceed();
  };

  // ---------- Hamle süresi ----------
  function syncTimer() {
    const G = S.G, on = G.mode === 'online', sure = on ? G.sure : G.k ? GAME.stages[G.k].sure : 0, key = GAME.timerKey ? GAME.timerKey(G) : String(G.ply);
    if (sure && S.myTurn()) { if (on && S.net && S.net.left && S.net.key !== key) { S.net.key = key; T.start(key, sure * 1000, Math.max(1000, S.net.left)); } else T.start(key, sure * 1000); } else T.stop();
  }
  T.onEnd = function () { const G = S.G; if (!G || !S.myTurn() || G.mode === 'online') return;   // çevrimiçi maçta süreyi sunucu işletir
    Kit.sfx('bad'); Kit.buzz('bad'); S.say(GAME.timeout(G, S) || tx('Süre doldu.')); S.moved(); };
  T.onTick = dt => { if (GAME.tick) GAME.tick(S.G, dt); };
  T.onSecond = () => saveGame();

  // ---------- Kayıt ----------
  // Telefon uygulamayı arka planda kapatabilir; oyun her değişiklikte cihaza yazılır ve kaldığı yerden devam eder.
  function saveGame() {
    const G = S.G;
    if (!G || GAME.over(G) || G.mode === 'online') Kit.store.del('oyun');   // çevrimiçi maç sunucuda durur
    else { const d = { v: CFG.SAVE_VERSION, at: Date.now(), G, t: T.key != null ? Math.round(T.left) : null }; d.s = Kit.sign(JSON.stringify(d)); Kit.store.set('oyun', d); }   // imzalı: elle değiştirilen maç kaydı açılmaz
  }
  function loadGame() {
    const d = Kit.store.get('oyun', null); if (!d || d.v !== CFG.SAVE_VERSION || !d.G || !Array.isArray(d.G.players) || GAME.over(d.G) || !GAME.valid(d.G)) return null;
    if (d.s != null) { const s = d.s; delete d.s; if (Kit.sign(JSON.stringify(d)) !== s) { Kit.store.del('oyun'); return null; } }
    return d;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
  window.addEventListener('pagehide', saveGame);

  // ---------- Oyun akışı ----------
  // idle: açılışta arkada duran ücretsiz alıştırma oyunu (seçimleri değiştirmez).
  function startGame(idle) {
    const o = S.opts, puz = !!o.puz && !!GAME.puzzle, train = idle === true || o.train || puz, k = train ? 0 : o.k; o.puz = false;
    let fee = 0;
    if (!train && !Kit.online() && !cdSeviye(k)) { showOffline(); return; }   // çevrimdışıyken alıştırma ve oyunun izin verdiği seviyeler (kullanıcı, 21 ve 26 Kasım 2026)
    // Çevrimdışı seviyeli maç (kullanıcı, 26 Kasım 2026): giriş ücreti hesaptan alınır, kazanç çevrimdışı kesede kalır, hesaba ödül ve ilerleme yazılmaz.
    // Böylece akçe bitince çevrimdışı oyun durur: oyuncu ertesi günün hediyesini bekler ya da çevrimiçinde akçe kazanır ("sonsuz döngüde çevrimdışında oyun oynayamaz").
    const cd = !train && !Kit.online();
    if (!train) {
      if (k > E.p.kmax && !cd) { showNew(); return; }
      if (o.mode === 'ai') { fee = feeOf(k); if (E.p.akce < fee) { showNew(); return; } }
    }
    if (S.G && S.G.mode === 'online' && Kit.net) Kit.net.leave();   // çevrimiçi maçtan çıkılır (sürüyorsa çekilme sayılır)
    forfeit(S.G);
    Kit.gen++; Kit.closeDlg(); T.stop();
    if (fee) E.payFee(fee);
    const G = S.G = puz ? GAME.puzzle() : GAME.create({ mode: o.mode, k, stage: k ? GAME.stages[k] : null });   // günün bulmacası: oyun GAME.puzzle verir (İzkapan'dan)
    G.mode = puz ? 'ai' : o.mode; G.k = k; G.fee = fee; G.prize = fee && !cd ? E.prizeOf(k) : 0;
    if (idle === true) G.bos = 1;   // açılışta arkada duran oyun: oyuncu kendisi başlatmadı (oyun bunu günlük ödül gibi tek seferlik haklarda kullanır)
    const boy = !train && k ? boyOf(k) : null; if (boy) { G.target = boy[1]; G.boy = boy[0]; G.prize = Math.round(G.prize * boy[2]); }   // kısa maç: hedef, ödül oranla
    if (o.mode === 'ai' && !puz && !Kit.online()) { G.cd = 1; G.t0 = Date.now(); }   // çevrimdışı oyun (alıştırma ya da seviyeli): küçük kazanç çevrimdışı keseye
    if ((fee || cd) && Kit.vip && Kit.vip.masa()) { G.vip = true; if (fee && !cd) G.prize = Math.round(Kit.vip.odul(k) * (boy ? boy[2] : 1)); }   // VIP masası: aynı giriş, daha yüksek ödül (kit/vip.js)
    G.players.forEach(p => { p.name = tx(p.name); });
    if (o.mode !== 'online' && !puz) { const n1 = adMy(); if (n1) G.players[0].name = n1; if (o.mode === 'local') { const n2 = Kit.adTemiz(o.ad2); if (n2) G.players[1].name = n2; } }
    S.say(cd ? tx('Çevrimdışı maç: giriş −{0} <i class="akce"></i>. Kazancın çevrimdışı kesene eklenir.', fmt(fee)) : fee ? tx('Giriş −{0}, kazanana {1} <i class="akce"></i>.', fmt(fee), fmt(G.prize)) : '');
    if (GAME.reset) GAME.reset(G, S);
    S.render();
    if (idle === true || CFG.NO_CINE) { S.proceed(); return; }
    Kit.sfx('intro'); Kit.cine(GAME.intro ? GAME.intro(G) : introHtml(G), 'intro lig' + (k ? ligOf(k) : 0), 2400, S.proceed);
  }
  // Bırakılan seviyeli maç kayıp sayılır (açık kapatma, 21 Kasım 2026): kaybedeceği maçı yarıda bırakıp galibiyet serisini ve VIP puanını korumak işe yaramaz.
  function forfeit(P) {
    if (!P || P.mode !== 'ai' || !P.k || !P.fee || P.cd || P.settled || GAME.over(P) || !(P.ply > 0)) return;   // çevrimdışı maçta giriş zaten gitti; hesaba kayıt yazılmaz
    P.settled = true; E.credit({ forfeit: true, k: P.k, lig: ligOf(P.k), won: false, tie: false, score: 0, fee: P.fee, prize: P.prize, diff: 0 });
    if (P.vip && Kit.vip) Kit.vip.mac(P, false);
  }
  // ---------- Çevrimdışı (kullanıcı, 21 Kasım 2026: "oyun çevrimdışında da oynanabilsin ama sadece alıştırma seviyesinde; kazanç çok düşük tutulsun,
  // çevrimiçinde aktif olması için abonelik gereksin; abone ise kazançları aktarılsın") ----------
  // Çevrimdışı biten her oyun (alıştırma ya da izinli seviyeli maç) çevrimdışı keseye küçük bir akçe ekler. 26 Kasım 2026'dan beri kese çevrimiçi hesaba aktarılmaz.
  const CD = { kazan: 3, kayip: 1, gun: 10, tavan: 300, ply: 12, ms: 45000 };
  const cdRec = () => { const r = E.p.rec = E.p.rec || {}; return (r.cd = r.cd || { akce: 0, n: 0, d: '', dn: 0 }); };
  function cdCredit(G, won) {
    const c = cdRec(), d = Kit.today(); if (c.d !== d) { c.d = d; c.dn = 0; }
    if ((G.ply || 0) < CD.ply || Date.now() - (G.t0 || 0) < CD.ms) return { yok: 'kisa' };   // hemen bitirilen oyun kazanç vermez
    if (c.dn >= CD.gun) return { yok: 'gun' };
    if (c.akce >= CD.tavan) return { yok: 'tavan' };   // aşağıda: seviyeli maçta kazanç seviyeyle artar
    const n = Math.min(won ? CD.kazan * (1 + (G.k || 0)) : CD.kayip, CD.tavan - c.akce); c.akce += n; c.n++; c.dn++; E.save(); return { n: n, top: c.akce };
  }
  const uye = () => !!(Kit.vip && Kit.vip.on());
  // Çevrimdışı kazanç çevrimdışında kalır (kullanıcı, 26 Kasım 2026): kese çevrimiçi hesaba aktarılmaz, üyelikle de.
  const CDKAL = () => tx('Çevrimdışı kazanç çevrimdışı kesede kalır; hesabına eklenmez.');
  const CDBITTI = () => tx('Akçen bitince yarınki günlük hediyeyi bekle ya da internete bağlan: satın al ya da oynayıp reklam izleyerek akçe kazan.');
  const cdCard = () => { const c = cdRec(); if (!c.akce) return ''; return '<div class="cdkart"><b>' + tx('Çevrimdışı kese: {0} <i class="akce"></i>', fmt(c.akce)) + '</b><small>' + tx('Çevrimdışı oyunlarda biriktirdin.') + ' ' + CDKAL() + '</small></div>'; };
  function showOffline() {
    Kit.openDlg('<h2 id="dlgT">' + tx('İnternet bağlantısı yok') + '</h2><p>' + cdNot() + ' ' + tx('Öteki oyunlar ve satın alma için internete bağlan.') + '</p>'
      + '<p class="note">' + tx('Çevrimdışında biten her oyun kesene küçük bir kazanç ekler: alıştırmada kazanınca {0}, kaybedince {1} <i class="akce"></i>; seviyeli maçta kazanç seviyeyle artar (günde en çok {2} oyun, kesede en çok {3}).', CD.kazan, CD.kayip, CD.gun, fmt(CD.tavan)) + ' ' + CDKAL() + ' ' + tx('Seviyeli maçın giriş ücreti hesabından alınır.') + ' ' + CDBITTI() + '</p>' + cdCard()
      + '<div class="foot"><button class="btn" data-act="kapat" type="button">' + tx('Kapat') + '</button><button class="btn pri" data-act="cd-alistirma" type="button" data-focus>' + tx('Alıştırma oyna') + '</button></div>', 'cevrimdisi');
  }
  S.cd = { credit: cdCredit, rec: cdRec, cfg: CD };   // sınama kancası
  Kit.on('cd-alistirma', () => { S.opts.train = true; saveOpts(); startGame(); });
  document.addEventListener('kit-baglanti', ev => {
    if (ev.detail) { Kit.toast(tx('İnternete bağlandın. Bütün oyunlar açık.'), 2600); }
    else Kit.toast(tx('İnternet bağlantısı kesildi. Süren oyunu bitirebilirsin.') + ' ' + cdNot(), 4500);
    if (Kit.dlg.kind === 'yeni') showNew();
  });
  function introHtml(G) {
    const st = G.k ? GAME.stages[G.k] : null;
    return (GAME.introArt ? '<div class="iwrap">' + GAME.introArt(G) : '') + '<div class="icard' + (G.vip ? ' vipc' : '') + '"><small>' + (G.vip ? tx('VIP MASASI') + ' · ' : '') + (st ? tx('SEVİYE {0} · {1}', G.k, esc(GAME.ligs[st.lig].name).toUpperCase()) : (G.puz ? tx('GÜNÜN BULMACASI') : tx('ALIŞTIRMA'))) + '</small><b>' + (st ? esc(st.name) : G.puz ? tx('Tek raunt, kurulu konum') : tx('Isınma turu')) + '</b><span>'
      + (G.fee ? tx('Giriş <i class="akce"></i> {0}', fmt(G.fee)) + ' · ' + tx('Ödül <i class="akce"></i> {0}', fmt(G.prize)) : tx('Ücretsiz')) + '</span></div>' + (GAME.introArt ? '</div>' : '');
  }
  function aiTurn() {
    const G = S.G; if (!G || GAME.over(G) || G.players[GAME.seat(G)].type !== 'ai') return;
    const gen = Kit.gen;
    GAME.aiTurn(G, r => { if (gen !== Kit.gen) return; r = r || {}; S.say(r.note || ''); Kit.sfx(r.sfx || 'opp'); S.render(); if (r.again) Kit.later(aiTurn, 800); else S.proceed(); }, S);
  }
  // Oyun bitti: hesap bir kez görülür, gösteri oynar, sonra sonuç penceresi açılır.
  function endFlow() {
    const G = S.G, res = GAME.result(G), ai = G.mode === 'ai';
    if (ai && G.k && !G.settled && !G.cd) {
      G.settled = true;
      if (GAME.settle) GAME.settle(G, res);   // oyuna özel oyun sonu hesabı (yıldız vb.); oyun başına bir kez
      G.reward = E.credit({ assist: !!(GAME.assisted && GAME.assisted(G)), k: G.k, lig: ligOf(G.k), won: res.winner === 0, tie: res.winner == null, score: G.players[0].score, fee: G.fee, prize: G.prize, diff: Math.abs(G.players[0].score - G.players[1].score), G });
      if (G.vip && Kit.vip) G.reward.vip = Kit.vip.mac(G, res.winner === 0);
    }
    if (ai && G.puz && !G.settled && GAME.settle) { G.settled = true; GAME.settle(G, res); }   // günün bulmacası: ödülsüz, yalnız yıldız (İzkapan'dan)
    if (ai && G.cd && !G.settled && G.ders == null) { G.settled = true; G.cdKaz = cdCredit(G, res.winner === 0); if (res.winner == null && G.fee) E.earn('akce', G.fee); }   // berabere: giriş geri verilir
    const w = G.reward || {}, won = ai ? res.winner === 0 : res.winner != null;
    if (res.winner == null) Kit.sfx('round'); else Kit.finale(won ? (w.rankUp || w.unlocked ? 'big' : 'win') : 'lose', !ai && won ? tx('{0} kazandı', G.players[res.winner].name) : w.unlocked ? tx('Seviye {0} açıldı: {1}', w.unlocked, GAME.stages[w.unlocked].name) : w.rankUp ? tx('Yeni rütbe: {0}', E.cfg.ranks[w.rankUp].name) : '');
    if (CFG.NO_CINE) showResult(); else Kit.later(showResult, res.winner == null ? 600 : 2900);   // gösteri bitince sonuç penceresi açılır
  }

  // ---------- Pencere parçaları ----------
  function balance() { return '<div class="bal"><span><i class="akce"></i> ' + fmt(E.p.akce) + '</span><span><i class="inci"></i> ' + E.inciYazi() + '</span></div>'; }
  function rankLine() {
    const R = E.cfg.ranks, r = E.rankOf(E.p.xp), A = R[r], N = R[r + 1], pct = N ? (E.p.xp - A.xp) / (N.xp - A.xp) * 100 : 100;
    return '<div class="rank"><div class="pl"><span>' + tx('Rütbe <b>{0}</b> · ödül bonusu <b>+%{1}</b>', A.name, A.bonus) + '</span><span class="xp">' + fmt(E.p.xp) + (N ? ' / ' + fmt(N.xp) : '') + '</span></div><div class="pb"><i style="width:' + pct.toFixed(0) + '%"></i></div><small>'
      + (N ? tx('{0} rütbesine {1} puan kaldı: ödül bonusun +%{2} olacak.', N.name, fmt(N.xp - E.p.xp), N.bonus) : tx('En yüksek rütbedesin.')) + '</small></div>';
  }
  function dailyBanner() {
    const D = E.cfg.daily, due = E.dailyDue(), n = due ? E.dailyNext() : E.p.dayN || 1, g = D[n];
    let days = '';
    for (let d = 1; d <= 7; d++) days += '<span class="' + (d < n || (!due && d === n) ? 'got' : d === n ? 'now' : '') + '"><small>' + tx('{0}. gün', d) + '</small><b>' + D[d].akce + '</b></span>';
    return '<div class="daily' + (due ? ' due' : '') + '"><div class="dh">' + tx('<b>Günlük hediye</b>') + '<span>' + (due ? tx('{0}. gün seni bekliyor', n) : tx('Bugünkü alındı. Yarın: {0} <i class="akce"></i>', D[(n % 7) + 1].akce)) + '</span></div><div class="days">' + days + '</div>'
      + (due ? '<button class="btn sm pri" data-act="gunluk" type="button">' + tx('Hediyeni al: +{0} <i class="akce"></i>, +{1} <i class="inci"></i>', g.akce, g.inci) + '</button>' : '') + '<small>' + tx('Her gün girersen hediye büyür. Bir gün atlarsan 1. günden başlar.') + '</small></div>';
  }
  function progressLine(btn) {
    const k = E.p.kmax, nx = k + 1; if (nx > E.max) return '';
    return '<div class="prog"><div class="pl"><span>' + tx('Seviye {0} için Seviye {1}{2} bir oyun kazan', nx, k, suf('loc', k)) + (btn ? ' ' + tx('ya da hemen aç.') : '.') + '</span>'
      + (btn ? '<button class="btn sm" data-act="erken-ac" type="button">' + tx('Aç') + coin('inci', E.openCost(nx)) + '</button>' : '') + '</div></div>';
  }
  const stageInfo = k => { const st = GAME.stages[k]; return tx('Rakip {0} · {1}{2}', AI_NAME[st.ai] || st.ai, st.sure ? tx('{0} sn', st.sure) : tx('süre yok'), st.info ? ' · ' + st.info : ''); };

  // ---------- Yeni oyun ----------
  const vipX = () => !!(Kit.vip && Kit.vip.masa());
  // Çevrimdışı kapsam (kullanıcı, 26 Kasım 2026): alıştırma her zaman açık. Seviyeli oyunda yalnız yapay zekaya karşı ve oyunun
  // GAME.cevrimdisi(k, uye) ile izin verdiği seviyeler açılır (Gulbaha: herkese Basit ligin 1. seviyesi, Kulüp üyesine Basit ligin hepsi). Kanca yoksa yalnız alıştırma.
  const cdSeviye = k => S.opts.mode === 'ai' && !!k && !!(GAME.cevrimdisi && GAME.cevrimdisi(k, uye()));
  const cdMac = k => !Kit.online() && cdSeviye(k);   // çevrimdışı seviyeli maç: giriş alınır, kazanç keseye; kilit aranmaz (ilerleme çevrimiçine aittir)
  const cdNot = () => GAME.cevrimdisiNot || tx('Çevrimdışıyken yalnız alıştırma oynanır.');
  // Maç uzunluğu (kullanıcı, 21 Kasım 2026: Zor ve Usta'da kısa maç da olsun, oyuncu seçsin). Oyun GAME.boylar(k) ile seçenekleri verir:
  // [[anahtar, hedef puan, oran, etiket], ...]; ilki tam maçtır. Giriş ve ödül oranla küçülür (yuvarlanır), seviye ilerlemesi aynıdır.
  const boyOf = k => { const b = GAME.boylar && k ? GAME.boylar(k) : null; if (!b || !b.length) return null; return b.find(x => x[0] === S.opts.boy) || b[0]; };
  const feeOf = k => { const b = boyOf(k), f = GAME.stages[k].fee; return b ? Math.max(1, Math.round(f * b[2])) : f; };
  const boySeg = k => { const b = GAME.boylar && k ? GAME.boylar(k) : null; if (!b || !b.length) return ''; const cur = boyOf(k);
    return Kit.seg('boy', tx('Maç uzunluğu'), b.map(x => [x[0], x[3]]), cur[0]) + '<p class="note">' + tx('Bu uzunlukta giriş {0} <i class="akce"></i>, ödül {1} <i class="akce"></i>.', fmt(feeOf(k)), fmt(Math.round((vipX() ? Kit.vip.odul(k) : E.prizeOf(k)) * cur[2]))) + '</p>'; };
  // Masa seçimi: normal ya da VIP (kit/vip.js). Üye olmayan VIP'e basınca VIP Salon açılır.
  const masaSeg = () => Kit.vip ? Kit.seg('masa', tx('Masa'), [['0', tx('Normal masa')], ['1', tx('✦ VIP masası')]], vipX() ? '1' : '0') + (vipX() ? '<p class="note vipin">' + tx('VIP masası: giriş aynı, ödül {0} katı; VIP puanı kazanırsın.', String(Kit.vip.cfg.odulX).replace('.', tx(','))) + ' ' + tx('Her maçta lüks görselli tahta, 3B pul ve 3B zar.') + '</p>' : '') : '';
  function showNew() {
    const o = S.opts, G = S.G, ai = o.mode === 'ai', ligs = GAME.ligs.length - 1, lig = o.lig || ligOf(Math.min(o.k, E.max)), sel = ligOf(Math.min(o.k, E.max)) === lig && (o.k <= E.p.kmax || cdMac(o.k)) ? o.k : 0;
    const short = !o.train && ai && sel ? feeOf(sel) - E.p.akce : 0, broke = E.p.akce < GAME.stages[1].fee;
    let body = '';
    if (o.train) body = '<p class="lvd">' + GAME.trainDesc + '</p>';
    else {
      const L = []; for (let n = 1; n <= ligs; n++) L.push([n, GAME.ligs[n].name]);
      body = (ai ? masaSeg() : '') + (ligs > 1 ? Kit.seg('lig', tx('Lig'), L, lig) : '') + '<p class="lvd">' + GAME.ligs[lig].desc + '</p><div class="fld"><span id="katL">' + tx('Seviye') + '</span><div class="stgs" role="group" aria-labelledby="katL">';
      for (let k = 1; k <= E.max; k++) {
        if (ligOf(k) !== lig) continue;
        const t = GAME.stages[k], lk = k > E.p.kmax && !cdMac(k);
        body += '<button type="button" class="stg" id="kat-' + k + '" data-act="kat" data-val="' + k + '" aria-pressed="' + (sel === k) + '"' + (lk ? ' disabled' : '') + '><span class="no">' + k + '</span><span class="tx"><b>' + esc(t.name) + '</b><small>' + stageInfo(k) + '</small></span>'
          + (lk ? '<span class="fee">' + tx('Kilitli') + '<small><i class="akce"></i> ' + fmt(t.fee) + '</small></span>'
            : ai && cdMac(k) ? '<span class="fee' + (E.p.akce < t.fee ? ' low' : '') + '"><span><i class="akce"></i> ' + fmt(t.fee) + '</span><small>' + tx('kazanç keseye') + '</small></span>'
            : ai ? '<span class="fee' + (E.p.akce < t.fee ? ' low' : '') + '"><span><i class="akce"></i> ' + fmt(t.fee) + '</span><small>' + tx('ödül {0}', fmt(vipX() ? Kit.vip.odul(k) : E.prizeOf(k))) + '</small></span>'
            : '<span class="fee"><small>' + tx('ücretsiz') + '</small></span>') + '</button>';
      }
      body += '</div></div>' + (sel ? boySeg(sel) : '') + progressLine(true);
      if (!ai) body += '<p class="note">' + tx('Aynı telefonda oyun ücretsizdir; ilerleme ve ödül kazandırmaz.') + '</p>';
      else if (!sel) body += '<p class="warn">' + tx('Bu ligde açık seviyen yok.') + '</p>';
      else if (short > 0 && !Kit.online()) body += '<div class="need"><p class="warn">' + tx('Giriş için {0} <i class="akce"></i> eksik.', fmt(short)) + ' ' + CDBITTI() + '</p></div>';
      else if (short > 0) body += '<div class="need"><p class="warn">' + tx('Giriş için {0} <i class="akce"></i> eksik.', fmt(short)) + '</p><div class="acts">' + (broke && !E.p.full ? '<button class="btn sm" data-act="yardim" type="button">' + (Kit.reklamVar() ? tx('Reklam izle: +{0} <i class="akce"></i>', E.cfg.aid) : tx('Destek al: +{0} <i class="akce"></i>', E.cfg.aid)) + '</button>' : '')
        + '<button class="btn sm pri" data-act="akce-al" type="button">' + tx('Akçe al: {0} <i class="akce"></i>', fmt(E.cfg.pack.akce)) + coin('inci', E.ip(E.cfg.pack.inci)) + '</button></div></div>';   // inci yetmezse doğrudan ödeme penceresi açılır
      if (G && !GAME.over(G) && G.fee && G.mode === 'ai') body += '<p class="note">' + tx('Süren oyunu bırakırsan maçı kaybetmiş sayılırsın; giriş ücreti geri gelmez: <i class="akce"></i> {0}', fmt(G.fee)) + '</p>';
    }
    const cdKapali = !o.train && !Kit.online() && !cdSeviye(sel);
    if (!Kit.online()) body = '<p class="' + (cdKapali ? 'warn' : 'note') + '">' + tx('İnternet bağlantısı yok.') + ' ' + cdNot() + (cdKapali && sel && ai && GAME.cevrimdisi ? ' ' + tx('Bu seviye çevrimdışı açılmaz.') : '') + (!o.train && !cdKapali ? ' ' + CDKAL() + ' ' + tx('Seviyeli maçın giriş ücreti hesabından alınır.') : '') + '</p>' + body;
    const blocked = !o.train && (!sel || short > 0 || cdKapali), s = Kit.settings;
    Kit.openDlg('<h2 id="dlgT">' + tx('Yeni oyun') + '</h2>' + balance() + (E.dailyDue() ? dailyBanner() : '') + (GAME.newTop ? GAME.newTop() : '') + (E.p.games > 0 ? rankLine() : '')
      + Kit.seg('mod', tx('Oyun'), [['1', tx('Alıştırma')], ['0', tx('Seviyeli oyun')]], o.train ? '1' : '0') + adAlani(o) + body
      + '<details class="more" id="dMore"' + (S.more || o.mode !== 'ai' ? ' open' : '') + '><summary>' + tx('Diğer ayarlar') + '</summary>' + Kit.seg('rakip', tx('Kime karşı'), [['ai', tx('Yapay zeka')], ['local', tx('Aynı telefonda 2 kişi')]], o.mode)
      + '<div class="fld"><span id="prefL">' + tx('Ses ve titreşim') + '</span><div class="seg" role="group" aria-labelledby="prefL"><button type="button" id="pref-sound" data-act="tercih" data-val="sound" aria-pressed="' + !!s.sound + '">' + (s.sound ? tx('Ses açık') : tx('Ses kapalı'))
      + '</button><button type="button" id="pref-haptic" data-act="tercih" data-val="haptic" aria-pressed="' + !!s.haptic + '">' + (s.haptic ? tx('Titreşim açık') : tx('Titreşim kapalı')) + '</button></div></div>'
      + (Kit.full && Kit.full.can && Kit.full.can() ? '<div class="fld"><span id="tamL">' + tx('Görünüm') + '</span><div class="seg" role="group" aria-labelledby="tamL"><button type="button" data-act="tamekran" aria-pressed="' + Kit.full.on() + '">' + (Kit.full.on() ? tx('Tam ekran açık') : tx('Tam ekran kapalı')) + '</button></div></div>' : '')
      + (Kit.yon ? Kit.yon.html() : '')   // ekran yönü (Profil'de de var)
      + '</details>'
      + '<div class="fld"><label for="dLang">' + tx('Dil') + (I18N.lang === 'en' ? '' : ' · Language') + '</label><select id="dLang" class="sel" data-change="dil">' + LANG_LIST.filter(r => r[0] === 'tr' || LANGS[r[0]]).map(r => '<option value="' + r[0] + '"' + (r[0] === I18N.lang ? ' selected' : '') + '>' + r[1] + '</option>').join('') + '</select></div>'
      + (CFG.DEV_TOOLS ? '<div class="tst"><button class="lnk" data-act="t-ac" type="button">' + tx('Test: tüm seviyeleri aç') + '</button><button class="lnk" data-act="t-akce" type="button">' + tx('Test: 1.000 akçe ekle') + '</button><button class="lnk" data-act="t-sifir" type="button">' + tx('İlerlemeyi sıfırla') + '</button></div>' : '')
      + (Kit.net && Kit.net.enabled ? '<div class="fld"><button class="btn" data-act="net-lobi" type="button">' + tx('Çevrimiçi oyna') + '</button>' + (GAME.newExtra ? ' ' + GAME.newExtra() : '') + '</div>' : '')
      + '<div class="foot"><button class="btn" data-act="kapat" type="button">' + tx('Vazgeç') + '</button><button class="btn pri" data-act="basla" type="button" data-focus' + (blocked ? ' disabled' : '') + '>' + tx('Başlat{0}', !o.train && ai && sel ? coin('akce', fmt(feeOf(sel))) : '') + '</button></div>',
    'yeni', { back: backToResult() });
    const m = $('#dMore'); if (m) m.addEventListener('toggle', () => { S.more = m.open; });
  }
  // Oyun bitmişken açılan pencereler kapanınca sonuç penceresine dönülür.
  function backToResult() { return S.G && S.G.netOver ? netResult : S.G && GAME.over(S.G) ? showResult : null; }
  const refocus = (fn, b) => { fn(); const a = b && b.id && document.getElementById(b.id); if (a) a.focus({ preventScroll: true }); };
  Kit.on('mod', b => { S.opts.train = b.dataset.val === '1'; refocus(showNew, b); });
  Kit.on('lig', b => { const o = S.opts; o.lig = +b.dataset.val; for (let q = E.max; q >= 1; q--) if (ligOf(q) === o.lig && q <= E.p.kmax) { o.k = q; break; } refocus(showNew, b); });   // ligin açık en üst seviyesi
  Kit.on('boy', b => { S.opts.boy = b.dataset.val; saveOpts(); refocus(showNew, b); });
  Kit.on('kat', b => { S.opts.k = +b.dataset.val; S.opts.lig = ligOf(S.opts.k); refocus(showNew, b); });
  Kit.on('masa', b => { if (b.dataset.val === '1' && !(Kit.vip && Kit.vip.on())) { Kit.vip.show(); return; } S.opts.vip = b.dataset.val === '1'; saveOpts(); refocus(showNew, b); });
  Kit.on('rakip', b => { S.opts.mode = b.dataset.val; refocus(showNew, b); });
  Kit.on('tercih', b => { const k = b.dataset.val; Kit.settings[k] = !Kit.settings[k]; Kit.saveSettings(); if (Kit.settings[k]) { if (k === 'haptic') Kit.buzz('tap'); else Kit.sfx('take'); } refocus(Kit.dlg.kind === 'profil' ? showProfile : showNew, b); });
  Kit.on('tamekran', b => { Kit.full.toggle(); setTimeout(() => refocus(Kit.dlg.kind === 'profil' ? showProfile : showNew, b), 120); });   // pencere içinden de açılır: çok dar ekranda üst şeritteki düğme gizlenir
  Kit.on('dil', sel => { Kit.settings.lang = sel.value; Kit.saveSettings(); saveGame(); location.reload(); });   // süren oyun kayıtlıdır, kaldığı yerden gelir
  Kit.on('basla', () => { saveOpts(); startGame(); });
  // Hemen oyna: açık seviyelerin içinde girişi karşılanabilen en üst seviye; hiçbiri karşılanamıyorsa alıştırma.
  Kit.on('hemen', () => {
    const o = S.opts; let k = Math.min(E.p.kmax, E.max); o.mode = 'ai'; o.vip = false;
    while (k > 1 && E.p.akce < feeOf(k)) k--;
    if (E.p.akce >= feeOf(k) && (Kit.online() || cdSeviye(k))) { o.train = false; o.k = k; o.lig = ligOf(k); } else o.train = true;
    saveOpts(); startGame();
  });
  Kit.on('bulmaca', () => { if (GAME.bulmaca) { GAME.bulmaca(); return; } S.opts.puz = true; startGame(); });   // oyun kendi bulmaca akışını GAME.bulmaca ile verebilir (Bizingo)
  Kit.on('erken-ac', () => { const nx = E.openNext(); if (nx) { S.opts.k = nx; S.opts.lig = ligOf(nx); S.opts.train = false; Kit.sfx('bonus'); showNew(); } else showEksik(E.openCost(E.p.kmax + 1), () => Kit.act('erken-ac')); });
  Kit.on('yardim', () => { if (E.p.akce < GAME.stages[1].fee) (Kit.reklamVar() ? Kit.showAd : cb => cb())(() => { E.earn('akce', E.cfg.aid); showNew(); }); });   // reklam yoksa kurtarma reklamsız verilir (oyuncu kilitlenmesin)
  Kit.on('gunluk', () => {
    const g = E.claimDaily(), k = Kit.dlg.kind;
    if (k === 'hediye') { if (Kit.vip && Kit.vip.due()) showDaily(); else Kit.closeDlg(); if (g) Kit.toast('+' + g.akce + ' <i class="akce"></i> · +' + g.inci + ' <i class="inci"></i>', 2600, true); } else if (k === 'carsi') showShop(); else showNew();
  });
  // Günün ilk açılışında hediye kendiliğinden öne gelir; oyuncu almadan da kapatabilir.
  function showDaily() { Kit.openDlg('<h2 id="dlgT">' + tx('Günlük hediye') + '</h2>' + dailyBanner() + (Kit.vip ? Kit.vip.hediyeHTML() : '') + cdCard() + '<div class="foot"><button class="btn" data-act="kapat" type="button">' + tx('Kapat') + '</button></div>', 'hediye'); }
  Kit.on('carsi', () => showShop());
  Kit.on('hediye-ac', () => showDaily());
  Kit.on('t-ac', () => { E.p.kmax = E.max; E.save(); showNew(); });
  Kit.on('t-akce', () => { E.earn('akce', 1000); showNew(); });
  Kit.on('t-sifir', () => { E.reset(); S.opts.k = 1; S.opts.lig = 0; saveOpts(); S.render(); showNew(); });
  Kit.on('t-inci', () => { E.earn('inci', 20); setTimeout(showShop, 80); });

  // ---------- Oyun sonu ----------
  function showResult() {
    const G = S.G; if (!G || !GAME.over(G)) return;
    if (AG && !G.agSay && G.mode !== 'online') { G.agSay = 1; AG.maSonrasi(); }   // ağ: maç sayacı ve hatırlatma (bir maçta bir kez)
    const res = GAME.result(G), ai = G.mode === 'ai', train = !G.k, w = G.reward || {}, staked = ai && G.fee > 0 && !G.cd, won = res.winner === 0, tie = res.winner == null;
    const nu = w.unlocked || 0, go = nu || (train ? Math.min(S.opts.k || 1, E.p.kmax) : 0), again = !train && ai ? feeOf(G.k) : 0, gap = G.players[1].score - G.players[0].score;
    const title = tie ? tx('Oyun berabere bitti') : ai ? (won ? tx('Oyunu kazandın') : tx('Oyunu rakip kazandı')) : tx('{0} oyunu kazandı', esc(G.players[res.winner].name));
    const gain = (h) => '<p class="gain">' + h + '</p>', cheer = h => '<p class="note cheer">' + h + '</p>';
    let h = '<h2 id="dlgT">' + title + '</h2><div class="final"><span>' + G.players[0].score + ' : ' + G.players[1].score + '</span><small>' + esc(G.players[0].name) + ' : ' + esc(G.players[1].name) + '</small></div>';
    if (res.rows && res.rows.length) h += '<div class="rows">' + res.rows.map(r => '<div><span>' + r[0] + '</span><span>' + r[1] + '</span></div>').join('') + '</div>';
    if (res.extra) h += res.extra;
    if (staked) {
      h += gain(won && w.assist ? tx('Yardımlı galibiyet: ödül yok, giriş gitti: <i class="akce"></i> −{0}. Seviye ilerlemesi için yardımsız kazanmalısın.', fmt(G.fee)) : won ? tx('Ödül: +{0} <i class="akce"></i> ve +{1} <i class="inci"></i>', fmt(w.payout || 0), w.winInci || 0) : tie ? tx('Giriş geri verildi: <i class="akce"></i> {0}', fmt(G.fee)) : tx('Giriş gitti: <i class="akce"></i> −{0}', fmt(G.fee)));
      if (w.vip) h += gain(tx('VIP masası: ödül {0} katı · +{1} VIP puanı', String(Kit.vip.cfg.odulX).replace('.', tx(',')), w.vip));
      if (w.streakBonus) h += gain(tx('Seri bonusu ({0} galibiyet üst üste): +{1} <i class="akce"></i>', w.streakN, fmt(w.streakBonus)));
      if (won && w.streakN) h += cheer(tx('{0}Bir sonrakini de kazanırsan seri bonusu +%{1}.', w.streakN > 1 ? tx('{0} galibiyetlik seridesin.', w.streakN) + ' ' : '', Math.min(E.cfg.streak.max, E.cfg.streak.step * w.streakN)));
      if (!won && !tie && gap > 0 && gap <= (GAME.closeGap || 3)) h += cheer(tx('Çok yaklaştın: aradaki fark yalnızca {0} puan.', gap));
      if (w.solace) h += gain(tx('Teselli kesesi: +{0} <i class="akce"></i>', fmt(w.solace))) + cheer(tx('Üst üste {0} oyun kaybettin; bu kese yeniden denemen için.', E.cfg.solace.after));
      if (w.adDone) h += gain(tx('Reklam bonusu: +{0} <i class="akce"></i>', fmt(w.adDone)));
      else if (w.adOffer) h += '<button class="btn ad" data-act="reklam" type="button">' + (won ? tx('Reklam izle: ödüle +{0} <i class="akce"></i>', fmt(w.adOffer)) : tx('Reklam izle: girişten geri +{0} <i class="akce"></i>', fmt(w.adOffer))) + '</button>';
      if (w.rankUp) h += '<p class="unl">' + tx('Yeni rütbe: {0}', E.cfg.ranks[w.rankUp].name) + '</p>' + gain(tx('Ödül bonusun artık +%{0}. Hediye: +{1} <i class="akce"></i> ve +{2} <i class="inci"></i>', E.cfg.ranks[w.rankUp].bonus, fmt(w.rankAkce), w.rankInci));
      h += '<p class="note xpn">' + tx('+{0} ustalık puanı', fmt(w.xp || 0)) + '</p>' + rankLine();
    }
    if (G.cd && G.fee && ai) h += gain(tie ? tx('Giriş geri verildi: <i class="akce"></i> {0}', fmt(G.fee)) : tx('Çevrimdışı maç girişi: <i class="akce"></i> −{0}', fmt(G.fee)));
    if (G.cdKaz) { const c = G.cdKaz; h += c.n ? gain(tx('Çevrimdışı oyun: +{0} <i class="akce"></i> çevrimdışı kesene eklendi (kesede {1}).', c.n, fmt(c.top))) + cheer(CDKAL())
      : cheer(c.yok === 'kisa' ? tx('Çok kısa süren oyun çevrimdışı kazanç vermez.') : c.yok === 'gun' ? tx('Bugünkü çevrimdışı kazanç sınırına ulaştın ({0} oyun).', CD.gun) : tx('Çevrimdışı kesen dolu ({0} <i class="akce"></i>).', fmt(CD.tavan))); }
    if (nu) h += '<p class="unl">' + tx('Seviye {0} açıldı: {1}', nu, esc(GAME.stages[nu].name)) + '</p>'; else if (ai && !train && !G.cd) h += progressLine(false);
    if (GAME.resultExtra) h += GAME.resultExtra(G);   // oyunun kendi sonuç ekleri (Gulbaha: son oyunun tekrarı)
    h += '<div class="foot"><button class="btn" data-act="ayarlar" type="button">' + tx('Ayarlar') + '</button>' + (GAME.share ? '<button class="btn" data-act="paylas" type="button">' + tx('Paylaş') + '</button>' : '')
      + (go ? '<button class="btn" data-act="yine" type="button">' + (train ? (G.puz ? tx('Yeni oyun') : tx('Yine alıştırma')) : tx('Yeni oyun{0}', again ? coin('akce', fmt(again)) : '')) + '</button><button class="btn pri" data-act="seviye" data-val="' + go + '" type="button" data-focus>' + tx('Seviye {0}{1} oyna{2}', go, suf('acc', go), GAME.stages[go].fee ? coin('akce', fmt(GAME.stages[go].fee)) : '') + '</button>'
        : '<button class="btn pri" data-act="yine" type="button" data-focus>' + tx('Yeni oyun{0}', again ? coin('akce', fmt(again)) : '') + '</button>') + '</div>';
    Kit.openDlg(h, 'sonuc', { sticky: true });
  }
  Kit.on('ayarlar', () => { S.opts.lig = 0; showNew(); });
  Kit.on('yine', () => startGame());
  Kit.on('seviye', b => { S.opts.k = +b.dataset.val; S.opts.lig = 0; S.opts.train = false; saveOpts(); startGame(); });
  Kit.on('reklam', () => { const w = S.G.reward; if (w && w.adOffer && !w.adDone) Kit.showAd(() => { w.adDone = w.adOffer; E.p.adN++; E.earn('akce', w.adOffer); showResult(); }); });
  Kit.on('paylas', () => Kit.share(GAME.share(S.G, GAME.result(S.G), S)));

  // ---------- Çarşı ----------
  // Çarşı ile "Sahip olduklarım" arasında sekme (kullanıcı, 19 Kasım 2026). Oyun GAME.sahip() ile kendi listesini verir.
  const shopTabs = on => GAME.sahip ? '<div class="dtabs" role="tablist"><button type="button" role="tab" data-act="carsi" aria-selected="' + (on === 'carsi') + '"' + (on === 'carsi' ? ' class="on"' : '') + '>' + CARSI() + '</button><button type="button" role="tab" data-act="sahip" aria-selected="' + (on === 'sahip') + '"' + (on === 'sahip' ? ' class="on"' : '') + '>' + tx('Sahip olduklarım') + '</button></div>' : '';
  function showOwned(msg) {
    Kit.openDlg('<h2 id="dlgT">' + tx('Sahip olduklarım') + '</h2>' + shopTabs('sahip') + (msg ? '<p class="warn">' + msg + '</p>' : '') + balance() + GAME.sahip()
      + '<div class="foot"><button class="btn" data-act="carsi" type="button">' + (GAME.shopBack || tx('Çarşıya git')) + '</button><button class="btn pri" data-act="kapat" type="button" data-focus>' + tx('Kapat') + '</button></div>', 'sahip');
  }
  S.showOwned = showOwned; S.showDaily = showDaily;
  Kit.on('sahip', () => showOwned());
  // Kategorili çarşı (kullanıcı, 20 Kasım 2026: "çarşı aşağı doğru çok uzun; kullanıcı derli toplu görsün, kullanımı olabildiğince basit"):
  // oyun GAME.shopCat(kat) verirse çarşı üstte sabit sekmelerle 6 kategoriye bölünür; uzun listeler küçük kartlı ızgaradır.
  const SHOPCATS = (GAME.shopCats || [['one', 'Öne çıkan'], ['tahta', 'Tahtalar'], ['zemin', 'Zeminler'], ['pul', 'Pul ve zar'], ['av', 'Avatar'], ['ses', 'Sesler'], ['inci', 'İnci ve üyelik']]).slice();   // GAME.shopCats: oyun kendi sekme listesini verir (Bizingo: Tintema düzeni)
  const CARSI = () => GAME.shopTitle || tx('Çarşı');   // GAME.shopTitle: pencerenin ve sekmenin adı (Bizingo: Mağaza)
  if (window.AlpayboraNetwork) SHOPCATS.push(['ag', '']);   // Keşfet: başlığı ağ modülünün kendi çevirisinden gelir
  const shopCats = () => (GAME.noDice && !GAME.shopCats ? SHOPCATS.flatMap(c => c[0] === 'pul' ? [['pul', 'Pul'], ['piyon', 'Piyon']] : [c]) : SHOPCATS);   // zarsız oyun: Pul ve Piyon ayrı sekme (İzkapan'dan)
  const catTabs = cat => '<div class="ctabs" role="tablist">' + shopCats().map(c => '<button type="button" role="tab" data-act="ckat" data-val="' + c[0] + '" aria-selected="' + (c[0] === cat) + '"' + (c[0] === cat ? ' class="on"' : '') + '>' + (c[0] === 'ag' ? AG.sekme() : tx(c[1])) + '</button>').join('') + '</div>';
  Kit.on('ckat', b => { S.shopCat = b.dataset.val; showShop(null, true); });
  // İnci yetmeyince oyuncu doğrudan satın almaya yönlendirilir (kullanıcı, 27 Kasım 2026: "yeterli paran ya da incin yok; hemen satın alma ve ödemeye doğru yönlendir").
  // need: gereken inci (indirimsiz); yine: ödeme bitince yarım kalan işi tamamlayan işlev. Eksiği kapatan en küçük paket öne çıkar; tek dokunuş ödeme ekranını açar.
  let eksikYine = null, eksikNeed = 0, eksikGeri = false;   // eksikGeri: yine yalnız önceki ekrana döndürür (alışverişi tamamlamaz)
  const inciPaket = () => E.cfg.products.map((p, i) => ({ p, i })).filter(x => x.p.inci > 0 && !x.p.sub && !x.p.shelf).sort((a, b) => a.p.inci - b.p.inci);
  function showEksik(need, yine, geri, hazir) {
    if (!hazir) need = E.ip(need); eksikNeed = need; eksikYine = yine || null; eksikGeri = !!geri;
    const lack = Math.max(1, need - E.p.inci), L = inciPaket(), yeter = L.find(x => x.p.inci >= lack) || L[L.length - 1], cd = !Kit.online();
    if (!L.length) { showShop(tx('Bunun için {0} <i class="inci"></i> gerekiyor, sende {1} var.', need, E.p.inci)); return; }
    Kit.sfx('warn');
    Kit.openDlg('<h2 id="dlgT">' + tx('İncin yetmiyor') + '</h2>' + balance()
      + '<p class="warn">' + tx('Bunun için {0} <i class="inci"></i> gerekiyor, sende {1} var. {2} <i class="inci"></i> eksik.', need, E.p.inci, lack) + '</p>'
      + '<p>' + (cd ? tx('Satın alma için internet bağlantısı gerekiyor.') : yine && !geri ? tx('Bir inci paketi seç; ödeme bitince alışverişin kendiliğinden tamamlanır.') : tx('Bir inci paketi seç; ödeme bitince kaldığın yerden sürdürürsün.')) + '</p>'
      + agKart()
      + '<div class="shop eksik">' + L.map(x => '<div class="it' + (x === yeter ? ' sec' : '') + '"><i class="inci big"></i><div class="tx"><b>' + x.p.name + ' · ' + x.p.inci + ' <i class="inci"></i></b><small>' + (x === yeter ? tx('Eksiğini kapatır') : x.p.inci < lack ? tx('Tek başına yetmez') : tx('Daha çok inci, daha uygun')) + '</small></div>'
        + '<button class="btn sm' + (x === yeter ? ' pri' : '') + '" data-act="eksik-al" data-val="' + x.i + '" type="button"' + (cd ? ' disabled' : '') + (x === yeter ? ' data-focus' : '') + '>' + tx('Satın al') + ' · ' + x.p.price + '</button></div>').join('') + '</div>'
      + '<p class="note">' + (window.KIT_BILLING ? tx('Ödeme App Store ya da Google Play üzerinden yapılır.') : tx('Deneme modu: gerçek ödeme alınmaz, fiyatlar örnektir.')) + '</p>'
      + '<div class="foot"><button class="btn" data-act="eksik-carsi" type="button">' + tx('Bedava inci yolları') + '</button><button class="btn" data-act="kapat" type="button">' + tx('Vazgeç') + '</button></div>', 'eksik');
  }
  // Oyun Ağı önce (kullanıcı, 29 Kasım 2026): inci yetmeyince ilk yol başka oyunlarımızı kurmak; ödülü alınmamış oyun yoksa günün büyük görevi.
  function agKart() {
    const AG = window.AlpayboraNetwork, f = AG && AG.firsat ? AG.firsat() : null; if (!f || Kit.cfg.NO_AG) return '';
    const ne = f.kalan ? tx('Oyunlarımızı kur: oyun başına +{0} <i class="inci"></i>', f.kesif) : !f.buyukTamam ? tx('Bugün başka bir oyunumuzda maç bitir: +{0} <i class="inci"></i>', f.oyna) : '';
    if (!ne) return '';
    return '<div class="shop eksik"><div class="it sec"><i class="inci big"></i><div class="tx"><b>' + ne + '</b><small>' + (f.kalan ? tx('{0} oyunumuz seni bekliyor. Bedava, satın alma gerekmez.', f.kalan) : tx('Alpaybora oyunları arasında geçiş yap, ödülü burada al.')) + '</small></div>'
      + '<button class="btn sm pri" data-act="eksik-ag" type="button">' + tx('Oyunlara bak') + '</button></div></div><p class="note">' + tx('Ya da bir inci paketi seç:') + '</p>';
  }
  // Öne çıkan ve Keşfet'in en üstünde Oyun Ağı vitrini (kullanıcı, 29 Kasım 2026: "diğer oyunları oyna ve inci kazan diyelim"; aynı gün "kardeş oyunları oyna" oldu; öne çıkanlar ve keşfette en üstte gözüksün").
  function agVitrin(cat) {
    const AG = window.AlpayboraNetwork, f = AG && AG.firsat ? AG.firsat() : null; if (!f || Kit.cfg.NO_AG) return '';
    const cg = AG.caprazGorev ? AG.caprazGorev() : {}, ok = '<i class="ok">✓</i>';
    const satir = (bitti, metin) => '<li class="' + (bitti ? 'bitti' : '') + '">' + (bitti ? ok : '<i class="inci"></i>') + '<span>' + metin + '</span></li>';
    const toplam = (f.kalan * f.kesif) + (cg.tamam ? 0 : f.gunluk) + (f.buyukTamam ? 0 : f.oyna);
    return '<div class="agvit" role="region" aria-label="' + tx('Kardeş oyunları oyna, inci kazan') + '"><div class="agv-ust"><b>' + tx('Kardeş oyunları oyna, inci kazan') + '</b>'
      + (toplam ? '<span class="agv-rozet">+' + toplam + ' <i class="inci"></i></span>' : '<span class="agv-rozet bitti">' + ok + '</span>') + '</div><ul>'
      + (f.kalan ? satir(false, tx('Yeni oyunumuzu kur: oyun başına +{0}', f.kesif)) : satir(true, tx('Bütün oyunlarımızın kurulum ödülü alındı')))
      + satir(!!cg.tamam, tx('Bugün başka bir oyunumuzu aç: +{0}', f.gunluk))
      + satir(!!f.buyukTamam, tx('Bugün başka bir oyunumuzda maç bitir: +{0}', f.oyna))
      + '</ul>' + (cat === 'ag' ? '' : '<button class="btn pri agv-btn" data-act="eksik-ag" type="button">' + tx('Oyunlara bak') + '</button>') + '</div>';
  }
  Kit.on('eksik-ag', () => { eksikYine = null; S.shopCat = 'ag'; showShop('', true); });
  S.eksik = showEksik;
  // Reklamla bedava inci (oyunlardan çekirdeğe taşındı, 29 Kasım 2026). Oyun çarşısında S.bedavaInci() ile gösterir; tam sürümde ya da reklam yokken boş.
  S.bedavaInci = function () {
    if (E.p.full || !Kit.reklamVar()) return '';
    const k = E.adInciKalan();
    return '<div class="fld"><span>' + tx('Bedava inci') + '</span><div class="shop"><div class="it"><i class="inci big"></i><div class="tx"><b>+' + E.cfg.adInci.n + ' <i class="inci"></i></b><small>' + tx('Bugün {0} hakkın kaldı', k) + '</small></div><button class="btn sm" data-act="reklam-inci" type="button"' + (k > 0 ? '' : ' disabled') + '>' + tx('Reklam izle') + '</button></div></div></div>';
  };
  Kit.on('reklam-inci', () => { if (E.adInciKalan() > 0) Kit.showAd(() => { E.p.rec.adInci.n++; E.earn('inci', E.cfg.adInci.n); E.save(); showShop(); }); });
  Kit.on('eksik-al', b => { const p = E.cfg.products[+b.dataset.val], need = eksikNeed, yine = eksikYine, geri = eksikGeri; if (!p) return;
    E.purchase(p, ok => {
      if (!ok) { showEksik(need, yine, geri, true); return; }
      S.render();
      if (E.p.inci < need) { showEksik(need, yine, geri, true); return; }   // küçük paket yetmedi: kalan eksikle yeniden
      Kit.closeDlg(); eksikYine = null;
      if (yine) yine();
      Kit.toast(yine && !geri ? tx('İnci eklendi, alışverişin tamamlandı.') : tx('İnci eklendi. Kaldığın yerden sürdürebilirsin.'), 3200);
    }); });
  Kit.on('eksik-carsi', () => { eksikYine = null; S.shopCat = 'inci'; showShop('', true); });
  function showShop(msg, top) {
    const cat = GAME.shopCat && S.shopCat !== 'hepsi' ? (S.shopCat || 'one') : null   /* 'hepsi': eski tek sayfa (sınamalar için) */, sc = Kit.$('#sheet'), keep = !top && Kit.dlg.kind === 'carsi' && sc ? sc.scrollTop : 0;
    const C = E.cfg, sets = Object.keys(E.sets).map(id => {
      const st = E.sets[id], own = E.owns(id), on = E.p.set === id;
      if (st.pk && !own) return '';   // st.pk: yalnız pakette satılan tahta; alınmadıysa listede görünmez (oyunun paket rafında görünür)
      return '<div class="it" data-set="' + id + '">' + (GAME.setPreview ? GAME.setPreview(id) : '<i class="sw" style="background:' + ((st.vars && st.vars[st.swatch || Object.keys(st.vars)[0]]) || 'var(--accent)') + '"></i>') + '<div class="tx"><b>' + esc(st.name) + '</b><small>' + esc(st.desc || '') + '</small></div>'
        + (on ? '<button class="btn sm" type="button" disabled>' + tx('Kullanılıyor') + '</button>' : own ? '<button class="btn sm" data-act="set" data-val="' + id + '" type="button">' + tx('Kullan') + '</button>' : st.vip ? '<button class="btn sm vipb" data-act="vip" type="button">' + tx('✦ VIP') + '</button>' : '<button class="btn sm" data-act="set" data-val="' + id + '" type="button">' + tx('Al') + (st.liste ? '<s class="liste">' + E.ip(st.liste) + '</s>' : '') + coin('inci', st.price) + '</button>' + (st.liste ? '<em class="yeni">%' + Math.round((1 - st.price / st.liste) * 100) + '</em>' : '')) + '</div>';
    }).join('');
    const prods = C.products.map((p, i) => { if (p.shelf || (p.noAds && !Kit.reklamVar())) return ''; /* p.shelf: oyunun kendi rafında satılan ürün (Gulbaha: taş setleri) */ const owned = (p.permanent && E.p.full) || (p.noAds && (E.p.noAds || E.p.full)) || !!(p.owned && p.owned()); /* p.owned: oyunun kendi kalıcı ürünleri (Gulbaha: takımlar) */ const st = !owned && p.state ? p.state() : ''; /* p.state: henüz alınamayan ürünün düğme yazısı (kumbara doluyor) */ return '<div class="it"><div class="tx"><b>' + p.name + '</b><small>' + p.desc + '</small></div><button class="btn sm' + (owned ? '' : ' pri') + '" data-act="urun" data-val="' + i + '" type="button"' + (owned || st ? ' disabled' : '') + '>' + (owned ? (p.sub ? tx('Üyesin') : tx('Sahipsin')) : st || p.price) + '</button></div>'; }).join('');
    const akceRow = '<div class="fld"><span>' + tx('Giriş ücretin yetmediğinde') + '</span><div class="shop"><div class="it"><i class="akce big"></i><div class="tx"><b>' + fmt(C.pack.akce) + ' <i class="akce"></i></b></div><button class="btn sm" data-act="akce-al" type="button">' + tx('Al') + coin('inci', C.pack.inci) + '</button></div></div></div>';
    const magaza = '<div class="fld"><span>' + tx('Mağaza') + '</span><div class="shop">' + prods + '</div>' + (window.KIT_ADS && KIT_ADS.privacy ? '<p class="note"><button class="lnk" data-act="reklam-gizlilik" type="button">' + tx('Reklam gizlilik seçenekleri') + '</button></p>' : '') + '<p class="note">' + (window.KIT_BILLING ? '' : tx('Deneme modu: gerçek ödeme alınmaz, fiyatlar örnektir.')) + '</p></div>';
    const foot = (CFG.DEV_TOOLS ? '<div class="tst"><button class="lnk" data-act="t-inci" type="button">' + tx('Test: 20 inci ekle') + '</button></div>' : '')
      + '<div class="foot"><button class="btn" data-act="geri-yukle" type="button">' + tx('Satın alımları geri yükle') + '</button><button class="btn pri" data-act="kapat" type="button" data-focus>' + tx('Kapat') + '</button></div>';
    if (cat) {
      Kit.openDlg('<h2 id="dlgT">' + CARSI() + '</h2>' + shopTabs('carsi') + balance() + catTabs(cat) + (msg ? '<p class="warn">' + msg + '</p>' : '')
        + (cat === 'one' || cat === 'ag' ? agVitrin(cat) : '')
        + (cat === 'one' ? (E.dailyDue() ? dailyBanner() : '') + (Kit.vip ? Kit.vip.banner() : '') : '')
        + (cat === 'ag' ? '' : GAME.shopCat(cat))   /* Keşfet yalnız Oyun Ağı'dır; oyunun rafları girmez */
        + (cat === 'tahta' ? '<div class="fld"><span>' + tx('Bütün tahtalar') + '</span><div class="shop grid">' + sets + '</div></div>' : '')
        + (cat === 'inci' ? (Kit.vip ? Kit.vip.banner() : '') + akceRow + magaza : '')
        + (cat === 'ag' && AG ? '<div class="fld"><span>' + AG.baslik() + '</span>' + AG.kesifHtml() + '</div>' : '')
        + foot, 'carsi', { back: backToResult() });
      if (keep && sc) sc.scrollTop = keep;
      return;
    }
    Kit.openDlg('<h2 id="dlgT">' + CARSI() + '</h2>' + shopTabs('carsi') + (msg ? '<p class="warn">' + msg + '</p>' : '') + balance() + (E.dailyDue() ? dailyBanner() : '')
      + (Kit.vip ? Kit.vip.banner() : '')   // VIP Salon girişi (kit/vip.js)
      + (GAME.shopTop ? GAME.shopTop() : '')   // oyunun vitrini: çarşının en üstünde (Gulbaha: 3B koleksiyon)
      + '<div class="fld"><span>' + tx('Giriş ücretin yetmediğinde') + '</span><div class="shop"><div class="it"><i class="akce big"></i><div class="tx"><b>' + fmt(C.pack.akce) + ' <i class="akce"></i></b></div><button class="btn sm" data-act="akce-al" type="button">' + tx('Al') + coin('inci', C.pack.inci) + '</button></div></div></div>'
      + '<div class="fld"><span>' + tx('Görünümler') + '</span><div class="shop">' + sets + '</div></div>'
      + (AG ? '<div class="fld"><span>' + AG.baslik() + '</span>' + AG.kesifHtml() + '</div>' : '')
      + (GAME.shopExtra ? GAME.shopExtra() : '')   // oyunun kendi rafları (Gulbaha: pul, zar, avatar)
      + '<div class="fld"><span>' + tx('Mağaza') + '</span><div class="shop">' + prods + '</div>' + (window.KIT_ADS && KIT_ADS.privacy ? '<p class="note"><button class="lnk" data-act="reklam-gizlilik" type="button">' + tx('Reklam gizlilik seçenekleri') + '</button></p>' : '') + '<p class="note">' + (window.KIT_BILLING ? '' : tx('Deneme modu: gerçek ödeme alınmaz, fiyatlar örnektir.')) + '</p></div>'
      + (CFG.DEV_TOOLS ? '<div class="tst"><button class="lnk" data-act="t-inci" type="button">' + tx('Test: 20 inci ekle') + '</button></div>' : '')
      + '<div class="foot"><button class="btn" data-act="geri-yukle" type="button">' + tx('Satın alımları geri yükle') + '</button><button class="btn pri" data-act="kapat" type="button" data-focus>' + tx('Kapat') + '</button></div>', 'carsi', { back: backToResult() });
  }
  Kit.on('set', b => { const id = b.dataset.val, own = Kit.dlg.kind === 'sahip', vip = Kit.dlg.kind === 'vip', vardi = E.owns(id); if (E.useSet(id)) { if (!vardi && Kit.olc) Kit.olc('urun_al', { tur: 'set', id, inci: E.sets[id].price, kampanya: E.sets[id].liste ? 1 : 0 }); Kit.sfx('take'); S.render(); vip ? Kit.vip.show() : own ? showOwned() : showShop(); } else showEksik(E.sets[id].price, () => { if (E.useSet(id)) { Kit.sfx('take'); S.render(); showShop(); } }); });
  Kit.on('akce-al', () => { const C = E.cfg, yeni = Kit.dlg.kind === 'yeni'; if (E.spend(C.pack.inci)) { E.earn('akce', C.pack.akce); Kit.sfx('take'); yeni ? showNew() : showShop(); } else showEksik(C.pack.inci, () => { if (E.spend(C.pack.inci)) { E.earn('akce', C.pack.akce); Kit.sfx('take'); yeni ? showNew() : showShop(); } }); });
  Kit.on('urun', b => { const p = E.cfg.products[+b.dataset.val]; E.purchase(p, (ok, test) => { if (ok) S.render(); showShop(ok && test ? tx('{0} eklendi (deneme alımı).', p.name) : ''); }); });
  Kit.on('reklam-gizlilik', () => { if (window.KIT_ADS && KIT_ADS.privacy) KIT_ADS.privacy(); });
  Kit.on('geri-yukle', () => E.restore(ok => { if (ok) showShop(); }));

  // ---------- Profil ----------
  // Oyuncunun kendi adı: Profil'de yazılır (en çok 16 harf), maçta "Sen" yerine görünür. Kayıt: rec().myName (arkadaşlık ve hediye mesajları da kullanır).
  const myName = () => String((E.p.rec && E.p.rec.myName) || '').trim();
  document.addEventListener('change', e => {
    if (!e.target || e.target.id !== 'pName') return;
    const v = Kit.adTemiz(e.target.value), r = (E.p.rec = E.p.rec || {}), old = myName() || tx('Sen'); e.target.value = v;
    r.myName = v; E.save(); Kit.sfx('place');
    if (S.G) { S.G.players.forEach(p => { if (p.type === 'human' && (p.name === old || p.name === tx('Sen'))) p.name = v || tx('Sen'); }); S.render(); }
    const n = $('#pNameOk'); if (n) n.textContent = v ? tx('Kaydedildi') : '';
  });
  function showProfile() {
    const p = E.p, R = E.rank(), stat = (l, v) => '<div><dt>' + l + '</dt><dd>' + v + '</dd></div>', extra = GAME.stats ? GAME.stats(p) : [];
    const badges = E.badges.map(b => '<li class="' + (p.badges.indexOf(b.id) >= 0 ? 'got' : '') + '"><b>' + b.name + '</b><span>' + b.desc + '</span></li>').join('');
    Kit.openDlg('<h2 id="dlgT">' + tx('Profil') + '</h2><div class="fld"><label for="pName">' + tx('Adın') + '</label><input id="pName" class="sel" maxlength="16" autocomplete="nickname" placeholder="' + tx('Sen') + '" value="' + esc(myName()) + '"><small id="pNameOk" class="note" aria-live="polite"></small></div><div class="prank"><div class="no">' + E.rankOf(p.xp) + '</div><div><b>' + R.name + '</b><span>' + fmt(p.xp) + ' ' + tx('ustalık puanı') + '</span></div></div><p class="note">' + E.form() + '</p><dl class="stats">'
      + stat(tx('Maç'), p.games) + stat(tx('Galibiyet'), p.wins) + (p.yardimli ? stat(tx('Yardımlı galibiyet'), p.yardimli) : '') + stat(tx('Galibiyet serisi'), p.streak) + stat(tx('En iyi seri'), p.best) + stat(tx('Günlük seri'), p.dayLast === Kit.today() || p.dayLast === Kit.yesterday() ? p.dayRun : 0) + stat(tx('Seviye'), p.kmax + ' / ' + E.max)
      + extra.map(x => stat(x[0], x[1])).join('') + '</dl><ul class="badges">' + badges + '</ul>'
      + '<div class="fld"><span id="sesL">' + tx('Seslendirme') + '</span><div class="seg" role="group" aria-labelledby="sesL"><button type="button" id="pref-voice" data-act="tercih" data-val="voice" aria-pressed="' + !!Kit.settings.voice + '">' + (Kit.settings.voice ? tx('Açık') : tx('Kapalı')) + '</button></div></div>'
      + (Kit.yon ? Kit.yon.html() : '') + (Kit.hatirlat ? Kit.hatirlat.html() : '') + (Kit.olc && Kit.olc.html ? Kit.olc.html() : '') + (Kit.puan ? Kit.puan.linkHTML() : '')
      + cdCard() + (GAME.profileExtra ? GAME.profileExtra() : '')   // oyunun kendi profil bölümü (Gulbaha: arkadaş listesi)
      + '<p class="note">' + tx('İlerleme bu cihazda saklanır. Alıştırma ve iki kişilik oyunlar istatistiğe girmez.') + (Kit.net && Kit.net.enabled ? ' <button class="lnk" data-act="kayit-sil" type="button">' + tx('çevrimiçi kaydımı sil') + '</button>' : '') + '</p>'
      + '<div class="foot"><button class="btn" data-act="profil-paylas" type="button">' + tx('Paylaş') + '</button><button class="btn pri" data-act="kapat" type="button" data-focus>' + tx('Kapat') + '</button></div>', 'profil', { back: backToResult() });
  }
  Kit.on('profil-paylas', () => Kit.share(tx('{0}\nRütbe: {1} · Seviye {2}\n{3} maç, {4} galibiyet · en iyi seri {5}', GAME.name, E.rank().name, E.p.kmax, E.p.games, E.p.wins, E.p.best)));
  Kit.on('kayit-sil', () => Kit.confirm(tx('çevrimiçi kaydımı sil'), tx('Takma adın ve puanın sunucudan silinir. Bu işlem geri alınamaz.'), tx('Sil'), ok => { if (ok) Kit.net.forget(); }));

  // ---------- Kurallar ve kısa tur ----------
  function showRules() {
    const C = E.cfg;
    Kit.openDlg('<h2 id="dlgT">' + tx('Kurallar') + '</h2>' + GAME.rules()
      + '<h3>' + tx('Seviyeler ve ödüller') + '</h3><ul class="rl"><li>' + tx('Alıştırma ücretsizdir. Seviyeli oyuna <i class="akce"></i> ile girilir; kazanan girişin {0} katını alır, berabere biten oyunda giriş geri verilir.', C.prizeX)
      + '</li><li>' + tx('Bir seviyede oyun kazanınca bir üstü açılır. Beklemek istemeyen bir üst seviyeyi <i class="inci"></i> ile açar.')
      + '</li><li>' + tx('Her oyun ustalık puanı kazandırır. Rütben yükseldikçe ödüllerine eklenen bonus büyür.')
      + '</li><li>' + tx('Üst üste her galibiyet ödüle +%{0} ekler (en çok +%{1}). Üst üste {2} oyun kaybedersen son girişinin %{3}\'i geri verilir.', C.streak.step, C.streak.max, C.solace.after, C.solace.pct)
      + '</li><li>' + tx('Her gün bir hediye seni bekler; art arda girdikçe büyür.') + '</li></ul>'
      + '<p class="note telif">' + tx('© 2026 Alpay Bora Altıntaş. Tüm hakları saklıdır. Bu oyun izinsiz kullanılamaz, paylaşılamaz, çoğaltılamaz.') + '</p>'
      + '<div class="foot">' + (GAME.tour ? '<button class="btn" data-act="tur" data-val="0" type="button">' + tx('Kısa turu göster') + '</button>' : '') + '<button class="btn pri" data-act="kapat" type="button" data-focus>' + tx('Tamam') + '</button></div>', 'kurallar', { back: backToResult() });
  }
  function showTour(i) {
    const TT = GAME.tour; i = Math.max(0, Math.min(TT.length - 1, i | 0)); const t = TT[i];
    Kit.openDlg('<p class="tstep">' + (i + 1) + ' / ' + TT.length + '</p><h2 id="dlgT">' + t[0] + '</h2><div class="tpic">' + t[1] + '</div><p>' + t[2] + '</p><div class="foot">'
      + (i < TT.length - 1 ? '<button class="btn" data-act="tur-bitti" type="button">' + tx('Geç') + '</button><button class="btn pri" data-act="tur" data-val="' + (i + 1) + '" type="button" data-focus>' + tx('İleri') + '</button>'
        : '<button class="btn" data-act="tur" data-val="0" type="button">' + tx('Baştan') + '</button><button class="btn pri" data-act="tur-bitti" type="button" data-focus>' + tx('Başla') + '</button>') + '</div>', 'tur');
  }
  Kit.on('tur', b => showTour(+b.dataset.val));
  Kit.on('tur-bitti', () => { Kit.closeDlg(); if (GAME.lessons) GAME.lessons(); });   // tur bitince ya da geçilince oyunun dersleri başlar (bitirilmediyse)
  S.showResult = showResult; S.showShop = showShop; S.showNew = showNew; S.showRules = showRules; S.showProfile = showProfile; S.startGame = startGame;

  // ---------- Başlat ----------
  $('#bRules').addEventListener('click', showRules);
  $('#bNew').addEventListener('click', () => { S.opts.lig = 0; showNew(); });
  $('#bProfile').addEventListener('click', showProfile);
  $('#bShop').addEventListener('click', () => showShop());
  $('#bGift').addEventListener('click', () => showDaily());   // üst şeritte her zaman görünen Hediye düğmesi (kullanıcı, 19 Kasım 2026)
  $('#bNoAds').addEventListener('click', () => showShop());
  Kit.onBack = () => !!(GAME.back && S.G && GAME.back(S.G, S));

  // ---------- Çevrimiçi ----------
  // Maç sunucuda yürür (sunucu/server.js); burada yalnızca gösterilir. Oyun tarafında gereken tek kanca GAME.netMove(G, m, benim mi) -> { note, sfx }.
  // Çevrimiçi maç akçe kazandırmaz ve seviyeleri etkilemez; hızlı eşleşmede çevrimiçi puan değişir.
  const N = Kit.net;
  function netAdopt(m) {   // m: sunucunun gönderdiği maç görünümü { seat, G, names, sure, left, rated }
    const G = S.G = m.G; G.mode = 'online'; G.k = 0; G.me = m.seat; G.sure = m.sure; G.rated = m.rated; G.fee = 0; G.prize = 0; G.hist = []; G.oppName = m.names[1 - m.seat];
    G.players.forEach((p, i) => { p.type = i === m.seat ? 'human' : 'remote'; p.name = i === m.seat ? (myName() || tx('Sen')) : m.names[i]; });
    S.net = { over: null, left: m.left };
    if (GAME.reset) GAME.reset(G, S);
  }
  function showNet(msg) {
    Kit.openDlg('<h2 id="dlgT">' + tx('Çevrimiçi') + '</h2>' + (msg ? '<p class="note">' + msg + '</p>' : '')
      + '<div class="fld"><label for="nName">' + tx('Takma adın') + '</label><input id="nName" class="sel" maxlength="16" autocomplete="nickname" value="' + esc(N.name) + '"></div>'
      + '<div class="fld"><button class="btn pri" data-act="net-hizli" type="button" data-focus>' + tx('Hızlı eşleşme') + '</button></div>'
      + '<div class="fld"><button class="btn" data-act="net-oda" type="button">' + tx('Arkadaşınla oyna: oda kur') + '</button></div>'
      + '<div class="fld"><label for="nCode">' + tx('Arkadaşının oda kodu') + '</label><div class="netrow"><input id="nCode" class="sel" maxlength="5" autocapitalize="characters" autocomplete="off"><button class="btn" data-act="net-katil" type="button">' + tx('Katıl') + '</button></div></div>'
      + '<p class="note">' + tx('Hızlı eşleşme puanlıdır; odalı oyun puanı etkilemez. Çevrimiçi oyun akçe kazandırmaz ve seviyelerini etkilemez.') + (N.rating ? ' ' + tx('Çevrimiçi puanın: {0}.', N.rating) : '') + '</p>'
      + '<div class="foot"><button class="btn" data-act="kapat" type="button">' + tx('Vazgeç') + '</button></div>', 'cevrimici', { back: backToResult() });
  }
  const netName = () => { const i = $('#nName'); if (i) N.setName(i.value); };
  const netBusy = () => !!S.G && S.G.mode === 'online' && !S.G.netOver;
  function netResult() {
    const G = S.G, m = S.net && S.net.over; if (!G || !m) return;
    const won = m.winner === G.me, tie = m.winner == null, why = { cekildi: won ? tx('Rakip çekildi') : tx('Çekildin'), ayrildi: won ? tx('Rakip oyundan ayrıldı') : tx('Bağlantın koptu ve süresinde dönemedin'), sure: won ? tx('Rakibin süresi üç kez doldu') : tx('Süren üç kez doldu') }[m.why];
    const rows = (why ? [[tx('Oyun nasıl bitti'), why]] : GAME.over(G) ? GAME.result(G).rows : []).concat(m.rating && G.rated ? [[tx('Çevrimiçi puanın'), m.rating.you + ' (' + (m.rating.d >= 0 ? '+' : '−') + Math.abs(m.rating.d) + ')']] : []);
    Kit.openDlg('<h2 id="dlgT">' + (tie ? tx('Berabere') : won ? tx('Oyunu kazandın') : tx('Oyunu kaybettin')) + '</h2><div class="final"><span>' + m.score[0] + ' : ' + m.score[1] + '</span><small>' + esc(G.players[0].name) + ' : ' + esc(G.players[1].name) + '</small></div>'
      + '<div class="rows">' + rows.map(r => '<div><span>' + r[0] + '</span><span>' + r[1] + '</span></div>').join('') + '</div>'
      + '<div class="foot"><button class="btn" data-act="ayarlar" type="button">' + tx('Yeni oyun') + '</button><button class="btn pri" data-act="net-rovans" type="button" data-focus>' + tx('Rövanş') + '</button></div>', 'sonuc');
  }
  Kit.on('net-lobi', () => showNet());
  Kit.on('net-hizli', () => { netName(); N.go('hizli'); });
  Kit.on('net-oda', () => { netName(); N.go('oda'); });
  Kit.on('net-katil', () => { const c = ($('#nCode').value || '').trim().toUpperCase(); if (c.length !== 5) { showNet(tx('Oda kodu beş karakterdir.')); return; } netName(); N.go('katil', { code: c }); });
  function netResign() { Kit.confirm(tx('Maçtan çekil'), tx('Çekilirsen maçı kaybedersin.'), tx('Çekil'), ok => { if (ok && netBusy()) N.send({ t: 'leave' }); }); }   // düğme pencerede değil, oyun ekranındadır
  Kit.on('net-rovans', () => { N.send({ t: 'rematch' }); Kit.toast(tx('Rövanş isteği gönderildi; rakip kabul ederse maç başlar.'), 4000); });
  if (N) {
    N.live = netBusy;
    N.on('start', m => { Kit.gen++; T.stop(); netAdopt(m); if (Kit.cineOn) Kit.skipCine(); S.say(tx('Rakibin: {0}.', esc(S.G.oppName))); Kit.sfx('intro'); S.render(); });
    N.on('state', m => {
      const G = S.G; if (!G || G.mode !== 'online') return;
      if (m.ply === G.ply + 1 && m.m && GAME.netMove) {   // rakibin hamlesi ya da süre dolunca sunucunun benim yerime oynadığı hamle
        const r = GAME.netMove(G, m.m, m.by === G.me) || {};
        S.say(m.timeout ? (m.by === G.me ? tx('Süren doldu: rastgele bir taşın oynadı.') : tx('Rakibin süresi doldu.')) : r.note || ''); Kit.sfx(m.timeout && m.by === G.me ? 'bad' : r.sfx || 'opp');
      } else if (m.ply !== G.ply) { netAdopt({ seat: G.me, G: m.G, names: G.me === 0 ? ['', G.oppName] : [G.oppName, ''], sure: G.sure, left: m.left, rated: G.rated }); S.say(''); }   // uyuşmazlık: sunucudaki durum geçerlidir
      m.G.players.forEach((p, i) => { S.G.players[i].score = p.score; });
      S.net.left = m.left; S.render();
    });
    N.on('over', m => {
      const G = S.G; if (!G || G.mode !== 'online') return;
      T.stop(); S.net.over = m; G.netOver = true; S.say(''); S.render();
      Kit.later(() => { if (m.winner == null) Kit.sfx('round'); else Kit.finale(m.winner === G.me ? 'win' : 'lose', ''); Kit.later(netResult, CFG.NO_CINE ? 0 : m.winner == null ? 600 : 2400); }, 600);
    });
    N.on('opp', m => { if (!netBusy()) return; if (m.on) S.say(tx('Rakip geri döndü.')); else S.say('', tx('Rakibin bağlantısı koptu; {0} sn beklenecek.', m.wait)); S.render(); });
    N.on('rematch', m => Kit.toast(m.gone ? tx('Rakip ayrıldı.') : tx('Rakip rövanş istiyor.'), 4500));
    N.on('down', () => { if (netBusy()) { S.say('', tx('Bağlantı koptu, yeniden bağlanılıyor…')); S.render(); } });
  }

  // Alpaybora Oyun Ağı (kit/alpaybora-network.js): Çarşı'da "Keşfet" sekmesi, kurulu oyun ödülü, günlük ağ görevi, maç sonu hatırlatma.
  const AG = window.AlpayboraNetwork;
  function agBaslat() {
    if (!AG || agBaslat.ok) return; agBaslat.ok = true;
    AG.init({ inciEkle: n => E.earn('inci', n), olc: (a, v) => { if (Kit.olc) Kit.olc(a, v); },
      yenile: () => { if (Kit.dlg.kind === 'carsi') showShop(); },
      kesfetAc: () => { S.shopCat = 'ag'; showShop(null, true); } });
  }
  function start(data) {
    setTimeout(agBaslat, 0);
    const first = Kit.store.get('secim', null) == null;   // ilk açılış: oyuncu alıştırmayla başlar
    E.init(GAME); translateStatic(); $('#bShop').setAttribute('aria-label', tx('Mağaza')); $('#bGift').setAttribute('aria-label', tx('Hediye')); $('.mark span').textContent = GAME.name; document.title = GAME.name;
    if (GAME.mark) $('.mark svg').outerHTML = GAME.mark;
    if (first) S.opts.train = true;
    if (!GAME.stages[S.opts.k] || S.opts.k > E.p.kmax) S.opts.k = E.p.kmax;
    S.opts.lig = 0;
    GAME.mount(S); E.paint();
    const hot = data && data.G && GAME.valid(data.G) ? data : null, saved = hot ? null : loadGame();
    if (hot || saved) {
      S.G = (hot || saved).G; Kit.gen++;
      S.say(hot ? '' : tx('Oyun kaldığı yerden devam ediyor.'));
      if (GAME.reset) GAME.reset(S.G, S);
      if (saved && saved.t != null && S.G.k && GAME.stages[S.G.k].sure && S.myTurn()) { T.start(GAME.timerKey ? GAME.timerKey(S.G) : String(S.G.ply), GAME.stages[S.G.k].sure * 1000, Math.max(1500, saved.t)); T.away(Math.max(0, Date.now() - (saved.at || Date.now()))); }   // kapalı geçen süre bekleme payından sonra düşer
      S.render();
      if (GAME.over(S.G)) showResult(); else S.proceed();
    } else if (Kit.net && Kit.net.enabled && Kit.store.get('cevrimici', 0)) { startGame(true);   // çevrimiçi maç sürüyordu: arkada sessizce beklenir, sunucu maçı geri getirir
    } else if (first && GAME.tour && !CFG.NO_TOUR) { startGame(true); saveOpts(); showTour(0); }   // ilk açılış: arkada alıştırma oyunu, önde kısa tur
    else if (S.opts.train) startGame();
    else { startGame(true); showNew(); }   // seviyeli oyun ücretli: açılışta kendiliğinden başlamaz, oyuncu seçer
    if (!first && (E.dailyDue() || (Kit.vip && Kit.vip.due())) && !Kit.dlg.kind) showDaily();
    if (Kit.net) Kit.net.resume();
    const H = window.claude && window.claude.hot;
    if (H && H.snapshot) H.snapshot(() => ({ G: JSON.parse(JSON.stringify(S.G)) }));
  }
  const H = window.claude && window.claude.hot;
  if (H && H.ready) H.ready(start); else start((H && H.data) || {});
})();
