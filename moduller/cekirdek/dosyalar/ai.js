'use strict';
// Oyun Çekirdeği · yapay zekâ araçları. Arayüzden bağımsızdır; simülasyonda ve sunucuda da çalışır.
// Üç parça var; oyun hangisi işine yararsa onu kullanır:
//   AI.pick   : puanlı hamlelerden seçim (Çintemani). kolay = rastgele, normal = en çok puan, zor = puan eksi rakibe bırakılan fırsat.
//   AI.mcts   : Monte Carlo ağaç araması (Oyun2'nin araması, oyundan bağımsız hale getirildi). Puan hesabı zor olan soyut oyunlar için.
//   AI.think  : aramayı ekranı dondurmadan, küçük dilimlerle çalıştırır (yalnızca tarayıcıda).
(function (root) {
  const AI = {};

  // moves: [{ total: puan, ... }]. level: 'kolay' | 'normal' | 'zor'. risk(m): bu hamleden sonra rakibe açılan fırsatın değeri.
  AI.pick = function (moves, level, risk, rnd) {
    rnd = rnd || Math.random;
    if (!moves.length) return null;
    if (level === 'kolay') return moves[Math.floor(rnd() * moves.length)];
    let best = null, bv = -1e9;
    for (const m of moves) { let v = m.total + rnd() * 0.5; if (level === 'zor' && risk) v -= risk(m); if (v > bv) { bv = v; best = m; } }
    return best;
  };

  // rules: { clone(s), moves(s) -> [m], play(s, m), over(s), turn(s) -> sıradaki oyuncu, winner(s) -> kazanan oyuncu ya da -1 (berabere),
  //          rollout(s, moves, rnd) -> m  (isteğe bağlı: rastgele oyunda hamle seçimi; verilmezse düz rastgele) }
  // Dönen iş: iterate() bir deneme oynatır, best() en çok denenen hamleyi verir.
  AI.mcts = function (rules, state, o) {
    o = o || {}; const rnd = o.rnd || Math.random, C = o.c || 1.1;
    const rootN = { m: null, p: null, ch: [], un: rules.moves(state).slice(), w: 0, v: 0, who: -1 };
    function iterate() {
      const s = rules.clone(state); let node = rootN;
      while (!node.un.length && node.ch.length) {
        const lg = Math.log(node.v); let best = null, bu = -1;
        for (const c of node.ch) { const u = c.w / c.v + C * Math.sqrt(lg / c.v); if (u > bu) { bu = u; best = c; } }
        rules.play(s, best.m); node = best;
      }
      if (node.un.length) {
        const m = node.un.splice((rnd() * node.un.length) | 0, 1)[0], who = rules.turn(s);
        rules.play(s, m);
        const child = { m, p: node, ch: [], un: rules.over(s) ? [] : rules.moves(s).slice(), w: 0, v: 0, who };
        node.ch.push(child); node = child;
      }
      let guard = 0;
      while (!rules.over(s) && guard++ < 2000) { const ms = rules.moves(s); if (!ms.length) break; rules.play(s, rules.rollout ? rules.rollout(s, ms, rnd) : ms[(rnd() * ms.length) | 0]); }
      const win = rules.winner(s);
      for (let n = node; n; n = n.p) { n.v++; if (n.who >= 0) n.w += win === n.who ? 1 : win < 0 ? 0.5 : 0; }
    }
    function best() { let top = null; for (const c of rootN.ch) if (!top || c.v > top.v) top = c; return top ? top.m : (rootN.un[0] != null ? rootN.un[0] : null); }
    return { iterate, best, root: rootN };
  };
  // Aramayı hemen, tek seferde çalıştırır (simülasyon ve sunucu için).
  AI.run = function (job, iters) { for (let i = 0; i < iters; i++) job.iterate(); return job.best(); };

  // o.maxIter: en çok deneme (cihaz hızından bağımsız güç ayarı), o.ms: en uzun süre, o.minMs: hamle çok ani gelmesin diye en kısa bekleme.
  // Dönen işlev aramayı iptal eder.
  AI.think = function (job, o, done) {
    let dead = false, count = 0;
    const t0 = performance.now(), maxIter = o.maxIter || 120000, ms = o.ms || 4000, minMs = o.minMs || 0;
    const finish = () => { if (!dead) done(job.best()); };
    const slice = () => {
      if (dead) return;
      const s0 = performance.now();
      while (performance.now() - s0 < 12 && count < maxIter) { const k = Math.min(24, maxIter - count); for (let i = 0; i < k; i++) job.iterate(); count += k; }
      const spent = performance.now() - t0;
      if (count < maxIter && spent < ms) setTimeout(slice, 0); else if (spent < minMs) setTimeout(finish, minMs - spent); else finish();
    };
    setTimeout(slice, 30);
    return () => { dead = true; };
  };

  if (typeof module !== 'undefined') module.exports = AI; else root.AI = AI;
})(typeof window !== 'undefined' ? window : globalThis);
