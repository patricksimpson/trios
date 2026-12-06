/* Trios card game: you against one or two computer players.
   Plain JavaScript (ES5 compatible for older Safari/iPad), no build step.
   index.html loads this file at the end of <body>.

   Easy mods: change CONFIG below.
   Bigger mods, by function:
     score()                  how a pile of won cards is scored (pairs multiply)
     key() / resolve()        who wins a battle (trump beats everything, then rank)
     award()                  what happens when someone wins (steal rule, triple check)
     botRedraw/wants/botPlay  the computer's brain
     *HTML() functions        what gets drawn; styles live in styles.css */
(function () {
var CONFIG = {
  botNames: ['Milo','Sunny','Waffle','Biscuit','Noodle','Pickles','Ziggy','Peaches','Gizmo','Mochi','Bramble','Tater','Sprout','Clover','Pebble','Banjo'],
  botColors: [null, '#2a9d8f', '#e76f51'], // avatar colours for seats 1 and 2
  rounds: 3,                               // rounds per game
  handSize: 3,                             // cards in hand after each refill
  asideTwoPlayer: 13,                      // cards set aside unseen each round with 1 opponent
  tripleWins: true,                        // three of a rank in one round wins the game
  defaultOpponents: 2,                     // 1 or 2 (2 = 3-player game)
  defaultSteal: false,                     // optional steal rule on at start
  botDelayMs: 900,                         // pause before cards flip and bots act
  bot: {
    swapBelow: 7,   // swap away the weakest card if it is not trump and ranks below this
    chaseFrom: 10   // play the best card for battle cards of this rank or higher
  }
};

var R = {11:'J', 12:'Q', 13:'K', 14:'A'};
var SU = ['♠','♥','♦','♣'];
var SN = {'♠':'Spades','♥':'Hearts','♦':'Diamonds','♣':'Clubs'};
var PL = {11:'Jacks', 12:'Queens', 13:'Kings', 14:'Aces'};
var RPS = ['Rock', 'Paper', 'Scissors'];
var app = document.getElementById('app');
var side = document.getElementById('side');
var S = null;
var timer = null;

function lbl(r) { return R[r] || String(r); }
function cs(c) { return lbl(c[0]) + c[1]; }
function plural(r) { return PL[r] || (r + 's'); }
function isRed(c) { return c[1] === '♥' || c[1] === '♦'; }
function has(arr, val) { return arr.indexOf(val) !== -1; }
function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
function uniq(arr) {
  var out = [];
  for (var i = 0; i < arr.length; i++) if (out.indexOf(arr[i]) === -1) out.push(arr[i]);
  return out;
}
function shuffle(a) {
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}
function freshDeck() {
  var d = [];
  for (var i = 0; i < SU.length; i++) {
    for (var r = 2; r <= 14; r++) d.push([r, SU[i]]);
  }
  return shuffle(d);
}
function tr() { return S.battle ? S.battle[1] : ''; }
function key(c) { return (c[1] === tr() ? 100 : 0) + c[0]; }
function ids() { return range(S.n); }
function nm(p) { return S.names[p]; }
function cnt(p, r) {
  return S.won[p].filter(function (x) { return x[0] === r; }).length;
}
function total(p) {
  return S.scores[p].reduce(function (a, b) { return a + b; }, 0);
}
function liveRound(p) {
  return inPlay() ? score(S.won[p] || []).t : 0;
}
function liveTotal(p) {
  return total(p) + liveRound(p);
}
function launchConfetti() {
  if (typeof window === 'undefined' || !document.body) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var existing = document.getElementById('trios-confetti');
  if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
  var canvas = document.createElement('canvas');
  canvas.id = 'trios-confetti';
  canvas.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:9999';
  document.body.appendChild(canvas);
  var ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx) return;
  var W = canvas.width = window.innerWidth;
  var H = canvas.height = window.innerHeight;
  var colors = ['#f2c14e', '#22c55e', '#ef4444', '#38bdf8', '#fbf7ee', '#f97316', '#a855f7'];
  var pieces = [];
  for (var i = 0; i < 110; i++) {
    pieces.push({
      x: Math.random() * W,
      y: -20 - Math.random() * H * 0.45,
      w: 7 + Math.random() * 6,
      h: 4 + Math.random() * 5,
      vx: (Math.random() - 0.5) * 3.2,
      vy: 2.6 + Math.random() * 3.8,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.22,
      col: colors[i % colors.length]
    });
  }
  var start = Date.now();
  function frame() {
    var elapsed = Date.now() - start;
    ctx.clearRect(0, 0, W, H);
    var alpha = elapsed > 2400 ? Math.max(0, 1 - (elapsed - 2400) / 900) : 1;
    ctx.globalAlpha = alpha;
    for (var j = 0; j < pieces.length; j++) {
      var p = pieces[j];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.04;
      p.rot += p.vr;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.col;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    if (elapsed < 3300) {
      if (window.requestAnimationFrame) window.requestAnimationFrame(frame);
      else setTimeout(frame, 16);
    } else if (canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  }
  frame();
}
function weakest(h) {
  return h.reduce(function (a, c) { return key(c) < key(a) ? c : a; });
}
function strongest(h) {
  return h.reduce(function (a, c) { return key(c) > key(a) ? c : a; });
}
function isGoodCard(c) { return c[1] === tr() || c[0] >= 11; }
function goodReason(c) {
  if (c[1] === tr() && c[0] >= 11) return 'a high trump';
  if (c[1] === tr()) return 'trump';
  return 'a high card';
}

function score(cards) {
  var m = {};
  for (var i = 0; i < cards.length; i++) {
    var rk = cards[i][0];
    m[rk] = (m[rk] || 0) + 1;
  }
  var t = 0, pairs = [], singles = [];
  var ranks = Object.keys(m).map(Number).sort(function (a, b) { return b - a; });
  for (var j = 0; j < ranks.length; j++) {
    var r = ranks[j], k = m[r];
    if (k === 2) {
      t += r * r;
      pairs.push(r + '×' + r);
    } else {
      t += r * k;
      for (var q = 0; q < k; q++) singles.push(String(r));
    }
  }
  var txt = pairs.concat(singles).join(' + ');
  return { t: t, text: !txt ? 'nothing won = 0' : (txt === String(t) ? txt : txt + ' = ' + t) };
}

/* ---------- game flow ---------- */
function newGame(n, steal) {
  clearTimeout(timer);
  var bots = shuffle(CONFIG.botNames.slice()).slice(0, 2);
  S = {
    n: n, steal: steal, cfg: { n: n, steal: steal },
    names: ['You', bots[0], bots[1]],
    round: 1, dealer: n - 1,
    scores: range(n).map(function () { return []; }),
    deck: [], aside: 0, hands: [], won: [], battle: null, plays: [], cont: [],
    order: [], ri: 0, sel: null, anim: false, phase: '', msg: '', hist: [],
    swaps: [], winp: null, winner: null, reason: '', breaks: null, rps: null
  };
  startRound();
}
function startRound() {
  S.deck = freshDeck(); S.aside = 0;
  if (S.n === 2 && CONFIG.asideTwoPlayer) {
    S.deck.splice(0, CONFIG.asideTwoPlayer);
    S.aside = CONFIG.asideTwoPlayer;
  }
  S.hands = ids().map(function () {
    return range(CONFIG.handSize).map(function () { return S.deck.pop(); });
  });
  S.won = ids().map(function () { return []; });
  S.hist = []; S.battle = null;
  nextBattle();
}
function nextBattle() {
  var need = S.hands.reduce(function (a, h) { return a + CONFIG.handSize - h.length; }, 0) + 1;
  if (S.deck.length < need) return endRound();
  for (var i = 0; i < S.hands.length; i++) {
    while (S.hands[i].length < CONFIG.handSize) S.hands[i].push(S.deck.pop());
  }
  S.battle = S.deck.pop();
  S.plays = ids().map(function () { return []; });
  S.cont = ids(); S.sel = null; S.confirmSwap = false; S.winp = null; S.lastGain = null; S.swaps = [];
  S.order = ids().map(function (k) { return (S.dealer + 1 + k) % S.n; });
  S.ri = 0; S.phase = 'redraw';
  runRedraw();
}
function runRedraw() {
  while (S.ri < S.n) {
    var p = S.order[S.ri];
    if (!S.deck.length) { S.ri = S.n; break; }
    if (p === 0) {
      S.msg = 'Battle card is <b>' + cs(S.battle) + '</b> (' + SN[tr()].toLowerCase() + ' are trump). Tap a card to play it, or swap once before playing.';
      return render();
    }
    botRedraw(p); S.ri++;
  }
  S.phase = 'play';
  S.msg = (S.swaps.length ? S.swaps.join(' and ') + ' swapped ' + (S.swaps.length > 1 ? 'a card each' : 'a card') + '. ' : '') +
    "Pick the card you'll play for <b>" + cs(S.battle) + '</b>.';
  render();
}
function humanPlay(i) {
  var c = S.hands[0].splice(i, 1)[0];
  S.plays[0].push(c);
  for (var j = 0; j < S.cont.length; j++) {
    if (S.cont[j] !== 0) botPlay(S.cont[j]);
  }
  reveal();
}
function reveal() { S.phase = 'reveal'; S.anim = true; S.msg = 'Flipping…'; render(); kick(); }
function resolve() {
  var cur = S.cont.map(function (p) { return [p, S.plays[p][S.plays[p].length - 1]]; });
  var best = Math.max.apply(null, cur.map(function (x) { return key(x[1]); }));
  var top = cur.filter(function (x) { return key(x[1]) === best; }).map(function (x) { return x[0]; });
  if (top.length === 1) {
    var winCard = null;
    for (var i = 0; i < cur.length; i++) if (cur[i][0] === top[0]) { winCard = cur[i][1]; break; }
    return award(top[0], winCard);
  }
  if (top.length === 3) return bust('Three-way tie, so the battle is a bust.');
  if (top.some(function (p) { return !S.hands[p].length; })) return bust('Still tied with no cards left, so the battle is a bust.');
  S.cont = top; S.phase = 'tie';
  if (has(top, 0)) {
    var other = top[0] === 0 ? top[1] : top[0];
    S.msg = 'Tie with ' + nm(other) + '! Play another card. Trump still counts.';
  } else {
    S.msg = top.map(nm).join(' and ') + ' tied, so they play again.';
  }
  render(); kick();
}
function bust(t) {
  S.hist.unshift('Bust on ' + cs(S.battle));
  S.hist.length = Math.min(S.hist.length, 8);
  S.msg = t + ' Nobody wins <b>' + cs(S.battle) + '</b>.';
  S.phase = 'result'; S.winp = null; S.lastGain = null; render();
}
function award(w, c) {
  var b = S.battle;
  var before = score(S.won[w]).t;
  S.won[w].push(b); S.winp = w;
  var line = nm(w) + ' won <b>' + cs(b) + '</b> with ' + cs(c);
  if (S.steal) {
    var vic = ids().filter(function (j) { return j !== w && cnt(j, c[0]) > 0; })
      .sort(function (a, z) { return cnt(z, c[0]) - cnt(a, c[0]); });
    if (vic.length) {
      var j = vic[0];
      var stIdx = -1;
      for (var k = 0; k < S.won[j].length; k++) if (S.won[j][k][0] === c[0]) { stIdx = k; break; }
      if (stIdx !== -1) {
        var st = S.won[j].splice(stIdx, 1)[0];
        S.won[w].push(st);
        line += ' and stole ' + cs(st) + ' from ' + (j === 0 ? 'you' : nm(j));
      }
    }
  }
  var after = score(S.won[w]).t;
  var delta = after - before;
  S.lastGain = { p: w, delta: delta, roundPts: after };
  S.hist.unshift(line.replace(/<\/?b>/g, '') + ' (+' + delta + ')');
  S.hist.length = Math.min(S.hist.length, 8);
  var tri = null;
  if (CONFIG.tripleWins) {
    var wonRanks = uniq(S.won[w].map(function (x) { return x[0]; }));
    for (var m = 0; m < wonRanks.length; m++) {
      if (cnt(w, wonRanks[m]) >= 3) { tri = wonRanks[m]; break; }
    }
  }
  if (tri !== null) {
    S.winner = w;
    S.reason = (w === 0 ? 'You' : nm(w)) + ' won three ' + plural(tri) + ' in one round — an instant win!';
    S.phase = 'over'; S.msg = '';
    render();
    if (w === 0) launchConfetti();
    return;
  }
  S.msg = line + ' <span class="gain-pill">+' + delta + ' pts &rarr; ' + after + ' this round</span>';
  S.phase = 'result'; render();
}
function endRound() {
  S.breaks = ids().map(function (p) { return score(S.won[p]); });
  ids().forEach(function (p) { S.scores[p].push(S.breaks[p].t); });
  S.battle = null; S.msg = '';
  if (S.round >= CONFIG.rounds) return finish();
  S.phase = 'roundEnd'; render();
}
function nextRound() {
  if (S.round >= CONFIG.rounds) return finish();
  S.round++; S.dealer = (S.dealer + 1) % S.n; startRound();
}
function finish() {
  var t = ids().map(total);
  var m = Math.max.apply(null, t);
  var tied = ids().filter(function (p) { return t[p] === m; });
  if (tied.length === 1) {
    S.winner = tied[0];
    S.reason = 'Highest total after ' + CONFIG.rounds + ' rounds.';
    S.phase = 'over'; render();
    if (S.winner === 0) launchConfetti();
    return;
  }
  S.rps = { tied: tied, score: m, last: '' };
  S.phase = 'rps'; render(); kick();
}
function throwRps(v) {
  var t = {};
  for (var i = 0; i < S.rps.tied.length; i++) {
    var p = S.rps.tied[i];
    t[p] = p === 0 ? v : Math.floor(Math.random() * 3);
  }
  var shown = S.rps.tied.map(function (p) { return nm(p) + ' ' + RPS[t[p]].toLowerCase(); }).join(', ');
  var vals = Object.keys(t).map(function (k) { return t[k]; });
  var set = uniq(vals);
  if (set.length !== 2) {
    S.rps.last = shown + '. No winner, throw again.';
    render(); return kick();
  }
  var win = (set[0] - set[1] + 3) % 3 === 1 ? set[0] : set[1];
  var winners = S.rps.tied.filter(function (p) { return t[p] === win; });
  if (winners.length === 1) {
    S.winner = winners[0];
    S.reason = 'Tied on points, then won at rock paper scissors (' + shown + ').';
    S.phase = 'over'; render();
    if (S.winner === 0) launchConfetti();
    return;
  }
  S.rps.tied = winners;
  S.rps.last = shown + '. ' + winners.map(nm).join(' and ') + ' go again.';
  render(); kick();
}
function kick() {
  clearTimeout(timer);
  if (S.phase === 'reveal') {
    timer = setTimeout(resolve, CONFIG.botDelayMs);
  } else if (S.phase === 'tie' && !has(S.cont, 0)) {
    timer = setTimeout(function () {
      for (var i = 0; i < S.cont.length; i++) botPlay(S.cont[i]);
      reveal();
    }, CONFIG.botDelayMs);
  } else if (S.phase === 'rps' && !has(S.rps.tied, 0)) {
    timer = setTimeout(function () { throwRps(0); }, CONFIG.botDelayMs);
  }
}

/* ---------- computer players ---------- */
function botRedraw(p) {
  var h = S.hands[p], w = weakest(h);
  if (w[1] !== tr() && w[0] < CONFIG.bot.swapBelow) {
    h.splice(h.indexOf(w), 1);
    h.push(S.deck.pop());
    S.swaps.push(nm(p));
  }
}
function wants() {
  var r = S.battle[0];
  return r >= CONFIG.bot.chaseFrom || ids().some(function (j) {
    return S.won[j].some(function (c) { return c[0] === r; });
  });
}
function botPlay(p) {
  var h = S.hands[p], c = wants() ? strongest(h) : weakest(h);
  h.splice(h.indexOf(c), 1); S.plays[p].push(c);
}

/* ---------- drawing ---------- */
function cardHTML(c, o) {
  o = o || {};
  var t = o.mark && c[1] === tr();
  var face = c[0] > 10 ? lbl(c[0]) : c[1];
  var cls = 'card' + (isRed(c) ? ' red' : '') + (t ? ' trump' : '') + (o.big ? ' big' : '') + (o.sel ? ' sel' : '') + (o.anim ? ' flip' : '');
  var name = lbl(c[0]) + ' of ' + SN[c[1]];
  var inner = '<span class="ix">' + lbl(c[0]) + '<br>' + c[1] + '</span><span class="pip">' + face + '</span><span class="ix b">' + lbl(c[0]) + '<br>' + c[1] + '</span>';
  return o.btn
    ? '<button class="' + cls + '" data-a="card" data-i="' + o.i + '" aria-label="' + name + '"' + (o.dis ? ' disabled' : '') + '>' + inner + '</button>'
    : '<div class="' + cls + '" role="img" aria-label="' + name + '">' + inner + '</div>';
}
function avatar(p) {
  var col = CONFIG.botColors[p] || '#888';
  var eyes = p === 1
    ? '<rect x="11" y="14" width="7" height="7" rx="1.5"/><rect x="22" y="14" width="7" height="7" rx="1.5"/>'
    : '<circle cx="15" cy="18" r="3.4"/><circle cx="25" cy="18" r="3.4"/>';
  return '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="' + col + '"/><circle cx="20" cy="20" r="18" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/><path d="M8 12a13 13 0 0 1 24 0" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/><g fill="#14201a">' + eyes + '</g><path d="M13 27q7 ' + (p === 1 ? 4 : 7) + ' 14 0" fill="none" stroke="#14201a" stroke-width="2.4" stroke-linecap="round"/></svg>';
}
function pileHTML(p) {
  var w = S.won[p] || [];
  if (!w.length) return '<span class="empty">No cards won yet</span>';
  var m = {};
  for (var i = 0; i < w.length; i++) {
    var rk = w[i][0];
    (m[rk] = m[rk] || []).push(w[i]);
  }
  return Object.keys(m).map(Number).sort(function (a, b) { return b - a; }).map(function (r) {
    var chips = m[r].map(function (c) {
      return '<span class="chip' + (isRed(c) ? ' red' : '') + '">' + cs(c) + '</span>';
    }).join('');
    return m[r].length > 1 ? '<span class="pair" title="Pair">' + chips + '</span>' : chips;
  }).join('');
}
function inPlay() { return has(['redraw', 'play', 'reveal', 'tie', 'result'], S.phase); }
function topHTML() {
  var differs = S.cfg.n !== S.n || S.cfg.steal !== S.steal;
  return '<div class="top"><div><h1>Trios</h1><div class="sub">Round ' + S.round + ' of ' + CONFIG.rounds + ', you against ' + ids().slice(1).map(nm).join(' and ') + (S.steal ? ', steal rule on' : '') + '</div></div>' +
    '<div class="ctrl"><span class="lab">Opponents</span>' +
    '<button class="btn' + (S.cfg.n === 2 ? ' on' : '') + '" data-a="opp" data-v="2" aria-pressed="' + (S.cfg.n === 2) + '">1</button>' +
    '<button class="btn' + (S.cfg.n === 3 ? ' on' : '') + '" data-a="opp" data-v="3" aria-pressed="' + (S.cfg.n === 3) + '">2</button>' +
    '<button class="btn' + (S.cfg.steal ? ' on' : '') + '" data-a="steal" aria-pressed="' + S.cfg.steal + '">Steal rule</button>' +
    '<button class="btn' + (differs ? ' pri' : '') + '" data-a="new">New game</button></div></div>';
}
function scorebarHTML() {
  var chips = ids().map(function (p) {
    var rPts = inPlay() ? score(S.won[p] || []).t : (S.scores[p][S.round - 1] || 0);
    var gTot = liveTotal(p);
    var gained = S.phase === 'result' && S.lastGain && S.lastGain.p === p;
    return '<div class="sb-item' + (p === 0 ? ' is-me' : '') + (gained ? ' is-gain' : '') + '">' +
      '<span class="sb-name">' + nm(p) + '</span>' +
      '<span class="sb-nums"><b class="sb-tot">' + gTot + '</b> <small>R' + S.round + ': ' + rPts + (gained ? ' (+' + S.lastGain.delta + ')' : '') + '</small></span>' +
      '</div>';
  }).join('');
  return '<section class="scorebar" aria-label="Live scores"><span class="sb-round">Round ' + S.round + '/' + CONFIG.rounds + '</span>' + chips + '</section>';
}
function seatHTML(p) {
  var gained = S.phase === 'result' && S.lastGain && S.lastGain.p === p;
  return '<div class="seat' + (gained ? ' seat-win' : '') + '"><div class="who">' + avatar(p) + '<b>' + nm(p) + '</b><span class="pts">' + score(S.won[p]).t + ' this round' + (gained ? ' (+' + S.lastGain.delta + ')' : '') + '</span></div>' +
    '<div class="minih" aria-label="' + S.hands[p].length + ' cards in hand">' + (inPlay() ? S.hands[p].map(function () { return '<i class="back"></i>'; }).join('') : '') + '</div>' +
    '<div class="pile">' + pileHTML(p) + '</div></div>';
}
function centerHTML() {
  var last = S.round >= CONFIG.rounds;
  if (S.phase === 'roundEnd') {
    return '<div class="panel"><h2>Round ' + S.round + ' done</h2><div class="rows">' +
      ids().map(function (p) { return '<div><span><b>' + nm(p) + '</b>: ' + S.breaks[p].text + '</span><span>' + total(p) + ' total</span></div>'; }).join('') +
      '</div><div class="acts"><button class="btn pri" data-a="round">' + (last ? 'Final scores' : 'Deal round ' + (S.round + 1)) + '</button></div></div>';
  }
  if (S.phase === 'over') {
    var w = S.winner;
    var isWin = w === 0;
    var ranked = ids().slice().sort(function (a, b) {
      if (a === w) return -1;
      if (b === w) return 1;
      return liveTotal(b) - liveTotal(a);
    });
    return '<div class="panel' + (isWin ? ' win-panel' : ' over-panel') + '">' +
      (isWin ? '<div class="win-badge">&#127942; Victory!</div>' : '<div class="over-badge">Game Over</div>') +
      '<h2>' + (isWin ? 'You Win!' : nm(w) + ' wins!') + '</h2><p class="win-reason">' + S.reason + '</p><div class="rows">' +
      ranked.map(function (p) {
        return '<div class="' + (p === w ? 'row-win' : '') + '"><span><b>' + (p === w ? '&#128081; ' : '') + nm(p) + '</b></span><span><b>' + liveTotal(p) + ' points</b></span></div>';
      }).join('') +
      '</div><div class="acts"><button class="btn pri" data-a="new">Play again</button></div></div>';
  }
  if (S.phase === 'rps') {
    var me = has(S.rps.tied, 0);
    return '<div class="panel"><h2>Tied at ' + S.rps.score + '</h2><p>' + S.rps.tied.map(nm).join(' and ') + ' play rock paper scissors until someone wins.' + (me ? ' Make your throw.' : '') + '</p>' +
      (S.rps.last ? '<p>' + S.rps.last + '</p>' : '') +
      (me ? '<div class="acts">' + RPS.map(function (x, i) { return '<button class="btn" data-a="rps" data-v="' + i + '">' + x + '</button>'; }).join('') + '</div>' : '') + '</div>';
  }
  var b = S.battle, shown = has(['reveal', 'tie', 'result'], S.phase);
  var deck = '<div class="deck"><div class="stack">' + (S.deck.length ? '<i class="back"></i>' : '<div class="hole"></div>') + '</div><span>' + S.deck.length + ' in the deck</span>' + (S.aside ? '<span>' + S.aside + ' set aside</span>' : '') + '</div>';
  var bc = '<div class="bc"><span class="lab">Battle card</span>' + cardHTML(b, { big: true }) + '<span class="trumpl">' + SN[b[1]] + ' are trump</span></div>';
  var slots = ids().map(function (p) {
    var pl = S.plays[p], c = pl[pl.length - 1], out = S.phase === 'tie' && !has(S.cont, p);
    var early = pl.length > 1 ? '<br><small>Tied with ' + pl.slice(0, -1).map(cs).join(', ') + '</small>' : '';
    var card = c && shown ? cardHTML(c, { mark: true, anim: S.anim && has(S.cont, p) }) : '<div class="hole"></div>';
    return '<div class="slot' + (S.phase === 'result' && S.winp === p ? ' win' : '') + (out ? ' out' : '') + '"><span>' + nm(p) + early + '</span>' + card + '</div>';
  }).join('');
  return deck + bc + '<div class="plays">' + slots + '</div>';
}
function meHTML() {
  var canPlay = S.phase === 'play' || (S.phase === 'tie' && has(S.cont, 0));
  var live = has(['redraw', 'play', 'tie'], S.phase);
  var hand = inPlay() ? S.hands[0].map(function (c, i) {
    return cardHTML(c, { btn: true, i: i, mark: live, sel: S.sel === i, dis: !(S.phase === 'redraw' || canPlay) });
  }).join('') : '';
  var selCard = (S.sel != null && S.hands[0][S.sel]) ? S.hands[0][S.sel] : null;
  var selLabel = selCard ? cs(selCard) : '';
  var acts = '';
  if (S.phase === 'redraw') {
    if (S.confirmSwap && selCard) {
      acts = '<div class="confirm-bar"><span>Swap <b>' + selLabel + '</b>? That\'s ' + goodReason(selCard) + '.</span>' +
        '<button class="btn warn" data-a="confirm-swap">Yes, swap ' + selLabel + '</button>' +
        '<button class="btn" data-a="cancel-swap">Cancel</button></div>';
    } else {
      acts = '<button class="btn pri" data-a="play"' + (!selCard ? ' disabled' : '') + '>' + (selCard ? 'Play ' + selLabel : 'Play card') + '</button>' +
        '<button class="btn swap-btn" data-a="swap"' + (!selCard || !S.deck.length ? ' disabled' : '') + '>' + (selCard ? '&#8644; Swap ' + selLabel : '&#8644; Swap card') + '</button>';
    }
  } else if (canPlay) {
    acts = '<button class="btn pri" data-a="play"' + (!selCard ? ' disabled' : '') + '>' + (selCard ? 'Play ' + selLabel : 'Play card') + '</button>';
  } else if (S.phase === 'result') {
    acts = '<button class="btn pri" data-a="next">Next battle</button>';
  }
  var myRound = score(S.won[0] || []).t;
  var myGain = S.phase === 'result' && S.lastGain && S.lastGain.p === 0;
  return '<section class="me">' + (S.msg ? '<p class="msg" aria-live="polite">' + S.msg + '</p>' : '') +
    (hand ? '<div class="hand">' + hand + '</div>' : '') +
    (acts ? '<div class="acts">' + acts + '</div>' : '') +
    '<div class="mine"><b>Your cards won</b><span class="pts-badge' + (myGain ? ' is-gain' : '') + '">R' + S.round + ': ' + myRound + ' pts' + (myGain ? ' (+' + S.lastGain.delta + ')' : '') + '</span><span class="pts-total">Total: ' + liveTotal(0) + '</span></div><div class="pile">' + pileHTML(0) + '</div></section>';
}
function sideHTML() {
  var rs = range(CONFIG.rounds);
  var rows = ids().map(function (p) {
    return '<tr class="' + (p === 0 ? 'me-row' : '') + '"><td>' + nm(p) + '</td>' + rs.map(function (k) {
      if (k < S.scores[p].length) return '<td>' + S.scores[p][k] + '</td>';
      if (k === S.round - 1 && inPlay()) return '<td class="live cur-cell">' + score(S.won[p]).t + '</td>';
      return '<td>—</td>';
    }).join('') + '<td class="tot-cell"><b>' + liveTotal(p) + '</b></td></tr>';
  }).join('');
  var hist = S.hist.length ? '<ul class="hist">' + S.hist.map(function (h) { return '<li>' + h + '</li>'; }).join('') + '</ul>' : '<p class="note">Battles this round will show here.</p>';
  return '<div class="box score-box"><h3>Scoreboard <span class="round-tag">Round ' + S.round + ' of ' + CONFIG.rounds + '</span></h3><div class="scroll"><table><thead><tr><th>Player</th>' +
    rs.map(function (k) { return '<th class="' + (k === S.round - 1 ? 'cur-col' : '') + '">R' + (k + 1) + '</th>'; }).join('') +
    '<th>Total</th></tr></thead><tbody>' + rows + '</tbody></table></div><p class="note">Highlighted column is the current round; Total includes live round points.</p></div><div class="box"><h3>This round</h3>' + hist + '</div>';
}
function render() {
  var pan = !inPlay();
  app.innerHTML = topHTML() + scorebarHTML() + '<section class="seats">' + ids().slice(1).map(seatHTML).join('') + '</section><section class="center' + (pan ? ' pan' : '') + '">' + centerHTML() + '</section>' + meHTML();
  side.innerHTML = sideHTML();
  S.anim = false;
}

/* ---------- clicks ---------- */
function findActionTarget(node) {
  while (node && node !== app) {
    if (node.getAttribute && node.getAttribute('data-a')) return node;
    node = node.parentNode;
  }
  return null;
}
function doSwap() {
  S.hands[0].splice(S.sel, 1);
  S.hands[0].push(S.deck.pop());
  S.sel = null;
  S.confirmSwap = false;
  S.ri++;
  return runRedraw();
}
app.addEventListener('click', function (e) {
  var b = findActionTarget(e.target);
  if (!b || b.disabled || !S) return;
  var a = b.getAttribute('data-a');
  if (a === 'card') {
    var i = +b.getAttribute('data-i');
    if (S.phase === 'redraw' || S.phase === 'play' || (S.phase === 'tie' && has(S.cont, 0))) {
      S.sel = S.sel === i ? null : i;
      S.confirmSwap = false;
      return render();
    }
    return;
  }
  if (a === 'play' && S.sel != null) {
    var idx = S.sel;
    S.sel = null;
    S.confirmSwap = false;
    if (S.phase === 'redraw') {
      S.ri++;
      while (S.ri < S.n && S.deck.length) {
        botRedraw(S.order[S.ri]);
        S.ri++;
      }
      S.phase = 'play';
    }
    if (S.phase === 'play' || (S.phase === 'tie' && has(S.cont, 0))) return humanPlay(idx);
    return;
  }
  if (a === 'swap' && S.phase === 'redraw' && S.sel != null && S.deck.length) {
    if (isGoodCard(S.hands[0][S.sel]) && !S.confirmSwap) {
      S.confirmSwap = true;
      return render();
    }
    return doSwap();
  }
  if (a === 'confirm-swap' && S.phase === 'redraw' && S.sel != null && S.deck.length) return doSwap();
  if (a === 'cancel-swap') { S.confirmSwap = false; return render(); }
  if (a === 'next' && S.phase === 'result') return nextBattle();
  if (a === 'round' && S.phase === 'roundEnd') return nextRound();
  if (a === 'rps' && S.phase === 'rps') return throwRps(+b.getAttribute('data-v'));
  if (a === 'opp') { S.cfg.n = +b.getAttribute('data-v'); return render(); }
  if (a === 'steal') { S.cfg.steal = !S.cfg.steal; return render(); }
  if (a === 'new') return newGame(S.cfg.n, S.cfg.steal);
});

try {
  newGame(CONFIG.defaultOpponents + 1, CONFIG.defaultSteal);
} catch (err) {
  app.innerHTML = '<h1>Trios</h1><p>Could not start the game: ' + String(err) + '</p>';
}
})();
