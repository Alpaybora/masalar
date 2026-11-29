'use strict';
// Oyun Çekirdeği · ilerleme ve ekonomi. Oyundan bağımsızdır; sayıları GAME.eco ile değiştirilir.
// Çintemani'den: iki para birimi (akçe: giriş ve ödül, inci: kolaylık ve görünüm), seviye kilidi, rütbe, seri bonusu,
//   günlük hediye, teselli kesesi, ödüllü reklam sıklığı.
// Oyun2'den: rozetler, form (son maçlar), tam sürüm, ödeme katmanı (deneme modu), saat geri alma denetimi, kazanç animasyonu.
// İlke (iki oyunda da aynı): teşvikler doğru bilgiye dayanır; sahte geri sayım, sahte kıtlık, gizlice ayarlanan rakip yoktur.
(function () {
  const D = {
    start: { akce: 100, inci: 5 },
    prizeX: 2,                                   // kazanan girişin kaç katını alır
    openCost: n => 4 + n * 4,                    // n. seviyeyi inciyle erken açmanın bedeli
    xpWin: 25,                                   // kazanınca ek ustalık puanı: seviye × xpWin
    winInci: [0, 3, 4, 6, 8],                    // kazanma incisi, lige göre
    winInciGun: 1,                               // günde kaç galibiyet inci verir (0: sınırsız). Kullanıcı, 29 Kasım 2026: oyuncu rezervini tüketip satın almaya,
                                                 //   reklama ve Oyun Ağı'na yönelsin; bedava incinin ana kaynağı reklam ve ağ, galibiyet değil.
    streak: { step: 3, max: 15 },                // seri bonusu: üst üste her galibiyet ödüle +%step ekler, en çok +%max
    daily: [null, { akce: 20, inci: 1 }, { akce: 30, inci: 1 }, { akce: 40, inci: 2 }, { akce: 60, inci: 2 }, { akce: 80, inci: 3 }, { akce: 100, inci: 3 }, { akce: 150, inci: 5 }],
    solace: { after: 3, pct: 25, min: 20 },      // üst üste 'after' kayıptan sonra teselli: son girişin %pct'i
    ads: { quiet: 3, gapEarly: 3, earlyUntil: 20, gap: 2, daily: 6, secs: 5, winPct: 25, backPct: 30 },
    pack: { akce: 200, inci: 10 },               // inciyle akçe paketi
    aid: 30,                                     // akçesi biten oyuncuya reklamla verilen akçe
    adInci: { n: 3, gun: 3 },                    // reklamla bedava inci: reklam başına n, günde en çok 'gun' kez (29 Kasım 2026: bedava incinin ana yolu reklam ve Oyun Ağı)
    badgeInci: 2,                                // rozet başına hediye inci
    hint: 1, time: 1, timeSec: 15,               // ipucu ve ek süre bedeli (inci)
    ranks: [null,
      { name: tx('Çırak'), xp: 0, bonus: 0 }, { name: tx('Kalfa'), xp: 600, bonus: 2, akce: 50, inci: 3 },
      { name: tx('Oyuncu'), xp: 2000, bonus: 4, akce: 100, inci: 5 }, { name: tx('Taktisyen'), xp: 5000, bonus: 6, akce: 200, inci: 8 },
      { name: tx('Stratejist'), xp: 10000, bonus: 8, akce: 400, inci: 10 }, { name: tx('Uzman'), xp: 20000, bonus: 10, akce: 800, inci: 15 },
      { name: tx('Usta'), xp: 40000, bonus: 12, akce: 1500, inci: 25 }, { name: tx('Büyükusta'), xp: 80000, bonus: 15, akce: 3000, inci: 40 }],
    // Gerçek parayla satılacak ürünler. Fiyatlar örnektir; mağaza açılırken belirlenir.
    products: [
      { id: 'tam', name: tx('Tam sürüm'), desc: tx('Bütün görünümler açık, ipucu ve ek süre bedava, reklamsız. Tek seferlik.'), price: '₺199,99', permanent: true },
      { id: 'reklamsiz', name: tx('Reklamsız oyun'), desc: tx('Tek seferlik; reklam kuşağını kaldırır. Ödüllü reklamlar isteğe bağlı kalır.'), price: '₺49,99', noAds: true },
      { id: 'inci60', name: tx('İnci kesesi'), desc: '60 <i class="inci"></i>', price: '₺29,99', inci: 60 },
      { id: 'inci250', name: tx('İnci sandığı'), desc: '250 <i class="inci"></i>', price: '₺79,99', inci: 250 }]
  };
  const E = Kit.eco = { cfg: D, p: null };
  // Hazır rozetler. Oyun kendininkileri GAME.badges ile ekler: { id, name, desc, test(p, res) }.
  const BADGES = [
    { id: 'ilk', name: tx('İlk galibiyet'), desc: tx('Yapay zekaya karşı bir maç kazan.'), test: p => p.wins >= 1 },
    { id: 'seri3', name: tx('Üçleme'), desc: tx('Üç maçı üst üste kazan.'), test: p => p.streak >= 3 },
    { id: 'gun7', name: tx('Yedi gün'), desc: tx('Yedi gün üst üste günlük hediyeni al.'), test: p => p.dayRun >= 7 }];

  E.init = function (game) {
    E.game = game; E.cfg = Object.assign({}, D, game.eco || {});
    E.stages = game.stages; E.max = game.stages.length - 1;
    E.sets = game.sets || { varsayilan: { name: tx('Varsayılan'), desc: '', price: 0 } };
    E.badges = BADGES.concat(game.badges || []);
    const first = Object.keys(E.sets)[0];
    E.fresh = () => ({ kmax: 1, akce: E.cfg.start.akce, inci: E.cfg.start.inci, xp: 0, games: 0, wins: 0, streak: 0, best: 0, lstreak: 0, last: [],
      dayLast: '', dayN: 0, dayRun: 0, dayMax: '', wiDay: '', wiN: 0, adDay: '', adN: 0, adAt: -99, sets: [first], set: first, badges: [], full: false, noAds: false, rec: {} });
    E.p = Object.assign(E.fresh(), E.load());
    if (!Kit.cfg.SINIRSIZ_INCI && E.p.gelistirme) {   // sınırsız inciyle oynanmış kayıt mağaza sürümüne taşınmaz
      E.p = E.fresh(); E.save(); Kit.store.del('oyun'); Kit.store.del('secim');   // yarım kalan maç ve ilk açılış seçimi de gider: oyun baştan, alıştırmayla başlar
      setTimeout(() => Kit.toast && Kit.toast(tx('Geliştirme dönemi kaydı sıfırlandı.'), 6000), 1500);
    }
    gelistirme();
    if (!E.sets[E.p.set]) E.p.set = first;
    E.p.kmax = Math.min(E.max, Math.max(1, E.p.kmax | 0));
    E.applySet();
  };
  // İmzalı kayıt: her kayıtta ana kayıt ve yedeği yazılır. Ana kayıt elle değiştirildiyse (imza tutmuyorsa) yedeğe dönülür.
  // İmzası olmayan eski kayıt bir kez kabul edilir ve imzalanır.
  // Geliştirme dönemi (config SINIRSIZ_INCI; kullanıcı, 22 Kasım 2026: "yaratım süresince sınırsız inci ver"): inci harcanınca azalmaz, kesede ∞ yazar.
  // Büyük sayı yalnız bellektedir: kayda oyuncunun gerçek incisi yazılır ve kayıt "gelistirme" diye işaretlenir. Ayar kapatılınca (mağaza sürümü)
  // işaretli kayıt açılışta sıfırlanır; sınırsız inciyle alınan hiçbir şey mağaza sürümüne geçmez. MAĞAZA SÜRÜMÜNDE AYAR false OLMALIDIR.
  const COK = 99999;
  E.inciYazi = () => (Kit.cfg.SINIRSIZ_INCI ? '∞' : E.p.inci);   // kesede ve bakiye satırlarında yazan inci
  function gelistirme() { if (!Kit.cfg.SINIRSIZ_INCI) return; if (E.p.inci !== COK) E.gercekInci = E.p.inci; E.p.inci = COK; E.p.gelistirme = 1; }
  const pack = p => { const d = Object.assign({}, p); delete d._s; if (Kit.cfg.SINIRSIZ_INCI) d.inci = E.gercekInci || 0; d.tMax = Kit.clock.max; d._s = Kit.sign(JSON.stringify(d)); return d; };
  const good = v => { if (!v || typeof v !== 'object') return false; if (!v._s) return 'eski'; const s = v._s, d = Object.assign({}, v); delete d._s; return Kit.sign(JSON.stringify(d)) === s; };
  E.load = function () {
    const a = Kit.store.get('ilerleme', null), b = Kit.store.get('ilerleme-y', null), ga = good(a);
    let p = ga ? a : good(b) === true ? b : null;
    if (a && !ga) { E.tampered = true; if (!p) p = {}; setTimeout(() => Kit.toast && Kit.toast(tx('Kayıt dosyası değiştirilmiş görünüyor; son sağlam kayda dönüldü.'), 6000), 1500); }
    p = Object.assign({}, p || {}); delete p._s;
    const int = v => Math.max(0, Math.floor(+v || 0));
    if ('akce' in p) p.akce = int(p.akce); if ('inci' in p) p.inci = int(p.inci); if ('xp' in p) p.xp = int(p.xp);
    Kit.clock.max = Math.max(Kit.clock.max, +p.tMax || 0);
    return p;
  };
  E.save = () => { if (Kit.cfg.SINIRSIZ_INCI) E.p.inci = COK; const d = pack(E.p); Kit.store.set('ilerleme', d); Kit.store.set('ilerleme-y', d); };
  E.reset = () => { E.p = E.fresh(); gelistirme(); E.save(); E.applySet(); E.paint(); };

  // ---------- Görünüm setleri ----------
  // İki yol da desteklenir: CSS'te [data-set="..."] kuralları (Çintemani) ya da set tanımındaki vars ile değişken ezme (Oyun2).
  E.applySet = function () {
    const st = document.documentElement.style, cur = E.sets[E.p.set] || {};
    for (const id in E.sets) for (const k in (E.sets[id].vars || {})) st.removeProperty(k);
    for (const k in (cur.vars || {})) st.setProperty(k, cur.vars[k]);
    document.documentElement.setAttribute('data-set', E.p.set);
  };
  E.owns = id => E.p.full || E.p.sets.indexOf(id) >= 0;
  E.useSet = function (id) {
    if (!E.owns(id)) { if (!E.spend(E.sets[id].price)) return false; E.p.sets.push(id); }
    E.p.set = id; E.save(); E.applySet(); return true;
  };

  // ---------- Kese ----------
  let buf = 0, bufT = 0;
  E.paint = function (delta) {
    const a = Kit.$('#akceN'), i = Kit.$('#inciN'), b = Kit.$('#bShop'), d = Kit.$('#purseD');
    if (a) a.textContent = Kit.fmt(E.p.akce); if (i) i.textContent = E.inciYazi();
    if (b) b.classList.toggle('gift', E.dailyDue());
    const gb = Kit.$('#bGift'); if (gb) gb.classList.toggle('due', E.dailyDue() || !!(Kit.vip && Kit.vip.due()));
    if (d && delta) { d.textContent = delta; d.classList.remove('go'); void d.offsetWidth; d.classList.add('go'); }
    if (Kit.fitTop) Kit.fitTop();
  };
  // kind: 'akce' | 'inci'. Art arda gelen kazançlar tek "+n" olarak gösterilir.
  E.earn = function (kind, n) {
    if (!(n > 0)) return;
    E.p[kind] += n; E.save();
    if (kind === 'inci') { buf += n; clearTimeout(bufT); bufT = setTimeout(() => { E.paint('+' + buf); buf = 0; }, 60); } else E.paint();
  };
  // İnci harcar. Tam sürüm sahibine bedava. Yetmezse false döner; çağıran çarşıyı açar.
  E.spend = function (n) {
    if (!n || E.p.full || Kit.cfg.SINIRSIZ_INCI) return true;
    if (E.p.inci < n) return false;
    E.p.inci -= n; E.save(); E.paint('−' + n); return true;
  };
  E.ip = n => n;   // gösterilen ve harcanan inci; kit/vip.js üyeye indirimli sayıyı döndürür
  E.payFee = function (fee) { if (E.p.akce < fee) return false; E.p.akce -= fee; E.save(); E.paint(); return true; };

  // ---------- Rütbe, ödül, seviye ----------
  E.rankOf = xp => { const R = E.cfg.ranks; let r = 1; while (r < R.length - 1 && xp >= R[r + 1].xp) r++; return r; };
  E.rank = () => E.cfg.ranks[E.rankOf(E.p.xp)];
  E.prizeOf = k => Math.round(E.stages[k].fee * E.cfg.prizeX * (1 + E.rank().bonus / 100));
  E.openCost = k => typeof E.cfg.openCost === 'function' ? E.cfg.openCost(k) : E.cfg.openCost[k];
  E.openNext = function () { const nx = E.p.kmax + 1; if (nx > E.max || !E.spend(E.openCost(nx))) return 0; E.p.kmax = nx; E.save(); return nx; };

  // ---------- Günlük hediye ----------
  // Art arda girilen her gün büyür (7 günde bir başa döner); bir gün atlanırsa 1. günden başlar.
  E.clockBack = () => !!E.p.dayMax && Kit.today() < E.p.dayMax;
  E.dailyDue = () => E.p.dayLast !== Kit.today() && !E.clockBack();
  E.dailyNext = () => E.p.dayLast === Kit.yesterday() ? (E.p.dayN % 7) + 1 : 1;
  E.claimDaily = function () {
    if (!E.dailyDue()) return null;
    const n = E.dailyNext(), g = E.cfg.daily[n];
    E.p.dayRun = E.p.dayLast === Kit.yesterday() ? (E.p.dayRun || 0) + 1 : 1;
    E.p.dayN = n; E.p.dayLast = E.p.dayMax = Kit.today(); E.p.akce += g.akce; E.p.inci += g.inci;
    E.save(); E.paint(); Kit.sfx('coins'); Kit.buzz('big'); E.checkBadges();
    return g;
  };

  // ---------- Ödüllü reklam sıklığı ----------
  // Reklamla bedava inci: bugün kalan hak. Kayıt alanı rec.adInci (oyunlardaki eski sürümle aynı; sayaç taşınırken sıfırlanmaz).
  E.adInciKalan = function () {
    const r = E.p.rec = E.p.rec || {}, d = Kit.today();
    if (!r.adInci || r.adInci.d !== d) r.adInci = { d: d, n: 0 };
    return Math.max(0, (E.cfg.adInci.gun | 0) - r.adInci.n);
  };
  // İlk 'quiet' oyunda hiç çıkmaz; 'earlyUntil' oyuna kadar 'gapEarly' oyunda bir, sonra 'gap' oyunda bir; günde en çok 'daily'.
  E.adAvailable = function () {
    const A = E.cfg.ads, p = E.p;
    if (p.full || !Kit.reklamVar()) return false;
    if (p.adDay !== Kit.today()) { p.adDay = Kit.today(); p.adN = 0; }
    return p.games > A.quiet && p.games - p.adAt >= (p.games <= A.earlyUntil ? A.gapEarly : A.gap) && p.adN < A.daily;
  };

  // ---------- Rozetler ----------
  E.checkBadges = function (res) {
    const got = [];
    E.badges.forEach(b => { if (E.p.badges.indexOf(b.id) < 0 && b.test(E.p, res || {})) { E.p.badges.push(b.id); E.p.inci += E.cfg.badgeInci; got.push(b); } });
    if (got.length) { E.save(); E.paint(); Kit.sfx('star'); if (Kit.toast) Kit.toast(tx('Rozet kazandın: ') + got.map(b => b.name).join(', ') + ' · +' + (got.length * E.cfg.badgeInci) + ' <i class="inci"></i>', 4200, true); }
    return got;
  };

  // ---------- Oyun sonu hesabı ----------
  // res: { k: seviye numarası, lig, won, tie, score: oyuncunun puanı, fee, prize, diff }.
  // Yalnızca yapay zekâya karşı seviyeli oyunlar için çağrılır. Dönen 'reward' sonuç penceresinde gösterilir.
  E.credit = function (res) {
    const p = E.p, C = E.cfg, R = C.ranks, w = { xp: 0, payout: 0 };
    // Yapay zeka yardımıyla kazanılan maç (kullanıcı, 21 Kasım 2026): ödül, puan, yıldız ve seviye ilerlemesi yok, giriş ücreti geri verilmez;
    // istatistiğe "yardımlı galibiyet" olarak yazılır, galibiyet ve seri sayılmaz.
    if (res.assist && res.won) { p.games++; p.yardimli = (p.yardimli || 0) + 1; w.assist = 1; E.save(); E.paint(); w.badges = []; return w; }
    if (res.forfeit) { p.games++; p.streak = 0; p.lstreak++; p.last.push(0); if (p.last.length > 20) p.last.shift(); w.forfeit = 1; E.save(); E.paint(); w.badges = []; return w; }   // bırakılan maç: kayıp sayılır, ödül ya da teselli yok
    p.games++;
    const r0 = E.rankOf(p.xp); w.xp = Math.max(0, res.score || 0) + (res.won ? C.xpWin * res.k : 0); p.xp += w.xp;
    const r1 = E.rankOf(p.xp);
    if (r1 > r0) { w.rankUp = r1; w.rankAkce = 0; w.rankInci = 0; for (let r = r0 + 1; r <= r1; r++) { w.rankAkce += R[r].akce || 0; w.rankInci += R[r].inci || 0; } p.akce += w.rankAkce; p.inci += w.rankInci; }
    p.last.push(res.won ? 1 : 0); if (p.last.length > 20) p.last.shift();
    if (res.won) {
      p.wins++;
      const gun = Kit.today(); if (p.wiDay !== gun) { p.wiDay = gun; p.wiN = 0; }
      w.wiCap = C.winInciGun | 0;
      if (!w.wiCap || p.wiN < w.wiCap) { w.winInci = C.winInci[res.lig] || C.winInci[1]; p.inci += w.winInci; p.wiN++; } else w.winInci = 0;
      w.wiN = p.wiN;
      w.payout = res.prize || 0; p.akce += w.payout;
      w.streakN = p.streak + 1; w.streakBonus = Math.round((res.prize || 0) * Math.min(C.streak.max, C.streak.step * p.streak) / 100);
      p.akce += w.streakBonus; p.streak = w.streakN; p.best = Math.max(p.best, p.streak); p.lstreak = 0;
      if (res.k === p.kmax && p.kmax < E.max) { p.kmax++; w.unlocked = p.kmax; }
    } else if (res.tie) { w.payout = res.fee || 0; p.akce += w.payout; }
    else {
      p.streak = 0; p.lstreak++;
      if (p.lstreak >= C.solace.after) { w.solace = Math.max(C.solace.min, Math.round((res.fee || 0) * C.solace.pct / 100)); p.akce += w.solace; p.lstreak = 0; }
    }
    if (res.fee && !res.tie && E.adAvailable()) { w.adOffer = res.won ? Math.round(w.payout * C.ads.winPct / 100) : Math.round(res.fee * C.ads.backPct / 100); p.adAt = p.games; }
    E.save(); E.paint();
    w.badges = E.checkBadges(res).map(b => b.id);
    return w;
  };
  // Son 10 maçın formu; oyuncu yalnızca kendi geçmişiyle karşılaştırılır.
  E.form = function () {
    const a = E.p.last.slice(-10), b = E.p.last.slice(-20, -10), w = a.reduce((x, y) => x + y, 0);
    if (!a.length) return tx('İlk maçlarını oyna, formun burada görünecek.');
    let s = tx('Son {0} maçta {1} galibiyet.', a.length, w);
    if (b.length === 10 && w > b.reduce((x, y) => x + y, 0)) s += tx(' Önceki 10 maça göre {0} fazla.', w - b.reduce((x, y) => x + y, 0));
    return s;
  };

  // ---------- Ödeme katmanı ----------
  // Prototipte deneme modunda çalışır: gerçek ödeme alınmaz, ürün onayla eklenir.
  // Uygulamada window.KIT_BILLING = { purchase(product) -> Promise<bool>, restore() -> Promise<[id]> } tanımlanır; gerisi aynı kalır.
  E.grant = function (prod) {
    if (prod.permanent) E.p.full = true;
    if (prod.noAds) E.p.noAds = true;
    if (prod.inci) E.p.inci += prod.inci;
    if (prod.akce) E.p.akce += prod.akce;
    E.save(); E.paint(prod.inci ? '+' + prod.inci : ''); Kit.sfx('coins');
  };
  E.purchase = function (prod, done) {
    const B = window.KIT_BILLING;
    if (!Kit.online()) { Kit.toast(tx('Satın alma için internet bağlantısı gerekiyor.'), 4000); done(false, false); return; }
    if (B && B.purchase) { B.purchase(prod).then(ok => { if (ok) E.grant(prod); done(!!ok, false); }, () => done(false, false)); return; }
    if (!Kit.trialOK()) { Kit.toast(tx('Satın alma şu an yapılamıyor: mağaza bağlantısı kurulamadı. Biraz sonra yeniden dene.'), 5000); done(false, false); return; }
    Kit.confirm(tx('Deneme satın alımı'), tx('{0} · {1} (örnek fiyat). Bu prototipte gerçek ödeme alınmaz; onaylarsan ürün deneme olarak eklenir. Uygulamada bu adımı App Store ya da Google Play\'in kendi ödeme ekranı yapar.', prod.name, prod.price),
      tx('Deneme olarak al'), ok => { if (ok) E.grant(prod); done(ok, true); });
  };
  E.restore = function (done) {
    const B = window.KIT_BILLING;
    if (B && B.restore) { B.restore().then(ids => { E.cfg.products.forEach(pr => { if ((pr.permanent || pr.give || pr.sub) && ids.indexOf(pr.id) >= 0) E.grant(pr); }); /* pr.give: oyunun kendi kalıcı ürünleri; pr.sub: süren abonelik */ done(true); }, () => done(false)); return; }
    Kit.toast(tx('Deneme modunda geri yüklenecek satın alım yok. Uygulamada tam sürüm mağaza hesabından geri gelir.'), 5000); done(false);
  };
})();
