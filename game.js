/* Trios card game: you against one or two computer players.
   Plain JavaScript, no build step. index.html loads this file at the end of <body>.

   Easy mods: change CONFIG below.
   Bigger mods, by function:
     score()                  how a pile of won cards is scored (pairs multiply)
     key() / resolve()        who wins a battle (trump beats everything, then rank)
     award()                  what happens when someone wins (steal rule, triple check)
     botRedraw/wants/botPlay  the computer's brain
     *HTML() functions        what gets drawn; styles live in styles.css */
{
const CONFIG={
  botNames:['Milo','Sunny','Waffle','Biscuit','Noodle','Pickles','Ziggy','Peaches','Gizmo','Mochi','Bramble','Tater','Sprout','Clover','Pebble','Banjo'],
  botColors:[null,'#2a9d8f','#e76f51'], // avatar colours for seats 1 and 2
  rounds:3,                            // rounds per game
  handSize:3,                          // cards in hand after each refill
  asideTwoPlayer:13,                   // cards set aside unseen each round with 1 opponent
  tripleWins:true,                     // three of a rank in one round wins the game
  defaultOpponents:2,                  // 1 or 2 (2 = 3-player game)
  defaultSteal:false,                  // optional steal rule on at start
  botDelayMs:900,                      // pause before cards flip and bots act
  bot:{
    swapBelow:7,   // swap away the weakest card if it is not trump and ranks below this
    chaseFrom:10,  // play the best card for battle cards of this rank or higher
  },
};

const R={11:'J',12:'Q',13:'K',14:'A'},SU=['♠','♥','♦','♣'],SN={'♠':'Spades','♥':'Hearts','♦':'Diamonds','♣':'Clubs'};
const PL={11:'Jacks',12:'Queens',13:'Kings',14:'Aces'},RPS=['Rock','Paper','Scissors'];
const app=document.getElementById('app'),side=document.getElementById('side');
let S=null,timer=null;
const lbl=r=>R[r]||String(r);
const cs=c=>lbl(c[0])+c[1];
const plural=r=>PL[r]||r+'s';
const isRed=c=>c[1]==='♥'||c[1]==='♦';
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const freshDeck=()=>{const d=[];for(const s of SU)for(let r=2;r<=14;r++)d.push([r,s]);return shuffle(d)};
const tr=()=>S.battle?S.battle[1]:'';
const key=c=>(c[1]===tr()?100:0)+c[0];
const ids=()=>[...Array(S.n).keys()];
const nm=p=>S.names[p];
const cnt=(p,r)=>S.won[p].filter(x=>x[0]===r).length;
const total=p=>S.scores[p].reduce((a,b)=>a+b,0);
const weakest=h=>h.reduce((a,c)=>key(c)<key(a)?c:a);
const strongest=h=>h.reduce((a,c)=>key(c)>key(a)?c:a);

function score(cards){
  const m={};for(const c of cards)m[c[0]]=(m[c[0]]||0)+1;
  let t=0;const pairs=[],singles=[];
  for(const r of Object.keys(m).map(Number).sort((a,b)=>b-a)){
    const k=m[r];
    if(k===2){t+=r*r;pairs.push(`${r}×${r}`)}else{t+=r*k;for(let i=0;i<k;i++)singles.push(String(r))}
  }
  const txt=pairs.concat(singles).join(' + ');
  return {t,text:!txt?'nothing won = 0':(txt===String(t)?txt:`${txt} = ${t}`)};
}

/* ---------- game flow ---------- */
function newGame(n,steal){
  clearTimeout(timer);
  const bots=shuffle([...CONFIG.botNames]).slice(0,2);
  S={n,steal,cfg:{n,steal},names:['You',...bots],round:1,dealer:n-1,scores:Array.from({length:n},()=>[]),deck:[],aside:0,hands:[],won:[],battle:null,plays:[],cont:[],order:[],ri:0,sel:null,anim:false,phase:'',msg:'',hist:[],swaps:[],winp:null,winner:null,reason:'',breaks:null,rps:null};
  startRound();
}
function startRound(){
  S.deck=freshDeck();S.aside=0;
  if(S.n===2&&CONFIG.asideTwoPlayer){S.deck.splice(0,CONFIG.asideTwoPlayer);S.aside=CONFIG.asideTwoPlayer}
  S.hands=ids().map(()=>Array.from({length:CONFIG.handSize},()=>S.deck.pop()));
  S.won=ids().map(()=>[]);S.hist=[];S.battle=null;
  nextBattle();
}
function nextBattle(){
  // the round ends when the deck can't refill everyone and still flip a battle card
  const need=S.hands.reduce((a,h)=>a+CONFIG.handSize-h.length,0)+1;
  if(S.deck.length<need)return endRound();
  for(const h of S.hands)while(h.length<CONFIG.handSize)h.push(S.deck.pop());
  S.battle=S.deck.pop();S.plays=ids().map(()=>[]);S.cont=ids();S.sel=null;S.winp=null;S.swaps=[];
  S.order=ids().map(k=>(S.dealer+1+k)%S.n);S.ri=0;S.phase='redraw';
  runRedraw();
}
function runRedraw(){
  // discard & redraw goes around starting left of the dealer
  while(S.ri<S.n){
    const p=S.order[S.ri];
    if(!S.deck.length){S.ri=S.n;break}
    if(p===0){S.msg=`The battle card is <b>${cs(S.battle)}</b>, so ${SN[tr()].toLowerCase()} are trump. Tap a card to swap it, or keep your hand.`;return render()}
    botRedraw(p);S.ri++;
  }
  S.phase='play';
  S.msg=(S.swaps.length?`${S.swaps.join(' and ')} swapped ${S.swaps.length>1?'a card each':'a card'}. `:'')+`Pick the card you'll play for <b>${cs(S.battle)}</b>.`;
  render();
}
function humanPlay(i){
  const c=S.hands[0].splice(i,1)[0];S.plays[0].push(c);
  for(const p of S.cont)if(p!==0)botPlay(p);
  reveal();
}
function reveal(){S.phase='reveal';S.anim=true;S.msg='Flipping…';render();kick()}
function resolve(){
  const cur=S.cont.map(p=>[p,S.plays[p][S.plays[p].length-1]]);
  const best=Math.max(...cur.map(x=>key(x[1])));
  const top=cur.filter(x=>key(x[1])===best).map(x=>x[0]);
  if(top.length===1)return award(top[0],cur.find(x=>x[0]===top[0])[1]);
  if(top.length===3)return bust('Three-way tie, so the battle is a bust.');
  if(top.some(p=>!S.hands[p].length))return bust('Still tied with no cards left, so the battle is a bust.');
  S.cont=top;S.phase='tie';
  S.msg=top.includes(0)?`Tie with ${nm(top.find(p=>p!==0))}! Play another card. Trump still counts.`:`${top.map(nm).join(' and ')} tied, so they play again.`;
  render();kick();
}
function bust(t){
  S.hist.unshift(`Bust on ${cs(S.battle)}`);S.hist.length=Math.min(S.hist.length,8);
  S.msg=`${t} Nobody wins <b>${cs(S.battle)}</b>.`;S.phase='result';S.winp=null;render();
}
function award(w,c){
  const b=S.battle;S.won[w].push(b);S.winp=w;
  let line=`${nm(w)} won <b>${cs(b)}</b> with ${cs(c)}`;
  if(S.steal){
    // steal rule: winning card matches a rank in someone's pile, take one of those too
    const vic=ids().filter(j=>j!==w&&cnt(j,c[0])>0).sort((a,z)=>cnt(z,c[0])-cnt(a,c[0]));
    if(vic.length){
      const j=vic[0],st=S.won[j].splice(S.won[j].findIndex(x=>x[0]===c[0]),1)[0];
      S.won[w].push(st);line+=` and stole ${cs(st)} from ${j===0?'you':nm(j)}`;
    }
  }
  S.hist.unshift(line.replace(/<\/?b>/g,''));S.hist.length=Math.min(S.hist.length,8);
  const tri=CONFIG.tripleWins&&[...new Set(S.won[w].map(x=>x[0]))].find(r=>cnt(w,r)>=3);
  if(tri){
    S.winner=w;S.reason=`${w===0?'You':nm(w)} won three ${plural(tri)} in one round, an instant win.`;
    S.phase='over';S.msg='';return render();
  }
  S.msg=line+'.';S.phase='result';render();
}
function endRound(){
  S.breaks=ids().map(p=>score(S.won[p]));
  ids().forEach(p=>S.scores[p].push(S.breaks[p].t));
  S.phase='roundEnd';S.battle=null;S.msg='';render();
}
function nextRound(){
  if(S.round>=CONFIG.rounds)return finish();
  S.round++;S.dealer=(S.dealer+1)%S.n;startRound();
}
function finish(){
  const t=ids().map(total),m=Math.max(...t),tied=ids().filter(p=>t[p]===m);
  if(tied.length===1){S.winner=tied[0];S.reason=`Highest total after ${CONFIG.rounds} rounds.`;S.phase='over';return render()}
  S.rps={tied,score:m,last:''};S.phase='rps';render();kick();
}
function throwRps(v){
  const t={};for(const p of S.rps.tied)t[p]=p===0?v:Math.floor(Math.random()*3);
  const shown=S.rps.tied.map(p=>`${nm(p)} ${RPS[t[p]].toLowerCase()}`).join(', ');
  const set=[...new Set(Object.values(t))];
  if(set.length!==2){S.rps.last=`${shown}. No winner, throw again.`;render();return kick()}
  const win=(set[0]-set[1]+3)%3===1?set[0]:set[1];
  const winners=S.rps.tied.filter(p=>t[p]===win);
  if(winners.length===1){S.winner=winners[0];S.reason=`Tied on points, then won at rock paper scissors (${shown}).`;S.phase='over';return render()}
  S.rps.tied=winners;S.rps.last=`${shown}. ${winners.map(nm).join(' and ')} go again.`;render();kick();
}
function kick(){
  // timers for the steps that don't wait on you
  clearTimeout(timer);
  if(S.phase==='reveal')timer=setTimeout(resolve,CONFIG.botDelayMs);
  else if(S.phase==='tie'&&!S.cont.includes(0))timer=setTimeout(()=>{for(const p of S.cont)botPlay(p);reveal()},CONFIG.botDelayMs);
  else if(S.phase==='rps'&&!S.rps.tied.includes(0))timer=setTimeout(()=>throwRps(0),CONFIG.botDelayMs);
}

/* ---------- computer players ---------- */
function botRedraw(p){
  const h=S.hands[p],w=weakest(h);
  if(w[1]!==tr()&&w[0]<CONFIG.bot.swapBelow){h.splice(h.indexOf(w),1);h.push(S.deck.pop());S.swaps.push(nm(p))}
}
function wants(){
  // worth fighting for: a high card, or one that makes a pair for anyone
  const r=S.battle[0];
  return r>=CONFIG.bot.chaseFrom||ids().some(j=>S.won[j].some(c=>c[0]===r));
}
function botPlay(p){
  const h=S.hands[p],c=wants()?strongest(h):weakest(h);
  h.splice(h.indexOf(c),1);S.plays[p].push(c);
}

/* ---------- drawing ---------- */
function cardHTML(c,o={}){
  const t=o.mark&&c[1]===tr(),face=c[0]>10?lbl(c[0]):c[1];
  const cls=`card${isRed(c)?' red':''}${t?' trump':''}${o.big?' big':''}${o.sel?' sel':''}${o.anim?' flip':''}`;
  const name=`${lbl(c[0])} of ${SN[c[1]]}`;
  const inner=`<span class="ix">${lbl(c[0])}<br>${c[1]}</span><span class="pip">${face}</span><span class="ix b">${lbl(c[0])}<br>${c[1]}</span>`;
  return o.btn?`<button class="${cls}" data-a="card" data-i="${o.i}" aria-label="${name}"${o.dis?' disabled':''}>${inner}</button>`:`<div class="${cls}" role="img" aria-label="${name}">${inner}</div>`;
}
function avatar(p){
  const col=CONFIG.botColors[p]||'#888';
  const eyes=p===1?'<rect x="11" y="14" width="7" height="7" rx="1.5"/><rect x="22" y="14" width="7" height="7" rx="1.5"/>':'<circle cx="15" cy="18" r="3.4"/><circle cx="25" cy="18" r="3.4"/>';
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="${col}"/><circle cx="20" cy="20" r="18" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/><path d="M8 12a13 13 0 0 1 24 0" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/><g fill="#14201a">${eyes}</g><path d="M13 27q7 ${p===1?4:7} 14 0" fill="none" stroke="#14201a" stroke-width="2.4" stroke-linecap="round"/></svg>`;
}
function pileHTML(p){
  const w=S.won[p]||[];if(!w.length)return '<span class="empty">No cards won yet</span>';
  const m={};for(const c of w)(m[c[0]]=m[c[0]]||[]).push(c);
  return Object.keys(m).map(Number).sort((a,b)=>b-a).map(r=>{
    const chips=m[r].map(c=>`<span class="chip${isRed(c)?' red':''}">${cs(c)}</span>`).join('');
    return m[r].length>1?`<span class="pair" title="Pair">${chips}</span>`:chips;
  }).join('');
}
const inPlay=()=>['redraw','play','reveal','tie','result'].includes(S.phase);
function topHTML(){
  const differs=S.cfg.n!==S.n||S.cfg.steal!==S.steal;
  return `<div class="top"><div><a class="hub-link" href="https://games.izerop.com/">&larr; All Games</a><h1>Trios</h1><div class="sub">Round ${S.round} of ${CONFIG.rounds}, you against ${ids().slice(1).map(nm).join(' and ')}${S.steal?', steal rule on':''}</div></div>
<div class="ctrl"><span class="lab">Opponents</span><button class="btn${S.cfg.n===2?' on':''}" data-a="opp" data-v="2" aria-pressed="${S.cfg.n===2}">1</button><button class="btn${S.cfg.n===3?' on':''}" data-a="opp" data-v="3" aria-pressed="${S.cfg.n===3}">2</button><button class="btn${S.cfg.steal?' on':''}" data-a="steal" aria-pressed="${S.cfg.steal}">Steal rule</button><button class="btn${differs?' pri':''}" data-a="new">New game</button></div></div>`;
}
function seatHTML(p){
  return `<div class="seat"><div class="who">${avatar(p)}<b>${nm(p)}</b><span class="pts">${score(S.won[p]).t} this round</span></div><div class="minih" aria-label="${S.hands[p].length} cards in hand">${inPlay()?S.hands[p].map(()=>'<i class="back"></i>').join(''):''}</div><div class="pile">${pileHTML(p)}</div></div>`;
}
function centerHTML(){
  const last=S.round>=CONFIG.rounds;
  if(S.phase==='roundEnd')return `<div class="panel"><h2>Round ${S.round} done</h2><div class="rows">${ids().map(p=>`<div><span><b>${nm(p)}</b>: ${S.breaks[p].text}</span><span>${total(p)} total</span></div>`).join('')}</div><div class="acts"><button class="btn pri" data-a="round">${last?'Final scores':'Deal round '+(S.round+1)}</button></div></div>`;
  if(S.phase==='over'){
    const w=S.winner;
    return `<div class="panel"><h2>${w===0?'You win!':nm(w)+' wins'}</h2><p>${S.reason}</p><div class="rows">${ids().map(p=>`<div><span><b>${nm(p)}</b></span><span>${total(p)} points</span></div>`).join('')}</div><div class="acts"><button class="btn pri" data-a="new">Play again</button></div></div>`;
  }
  if(S.phase==='rps'){
    const me=S.rps.tied.includes(0);
    return `<div class="panel"><h2>Tied at ${S.rps.score}</h2><p>${S.rps.tied.map(nm).join(' and ')} play rock paper scissors until someone wins.${me?' Make your throw.':''}</p>${S.rps.last?`<p>${S.rps.last}</p>`:''}${me?`<div class="acts">${RPS.map((x,i)=>`<button class="btn" data-a="rps" data-v="${i}">${x}</button>`).join('')}</div>`:''}</div>`;
  }
  const b=S.battle,shown=['reveal','tie','result'].includes(S.phase);
  const deck=`<div class="deck"><div class="stack">${S.deck.length?'<i class="back"></i>':'<div class="hole"></div>'}</div><span>${S.deck.length} in the deck</span>${S.aside?`<span>${S.aside} set aside</span>`:''}</div>`;
  const bc=`<div class="bc"><span class="lab">Battle card</span>${cardHTML(b,{big:true})}<span class="trumpl">${SN[b[1]]} are trump</span></div>`;
  const slots=ids().map(p=>{
    const pl=S.plays[p],c=pl[pl.length-1],out=S.phase==='tie'&&!S.cont.includes(p);
    const early=pl.length>1?`<br><small>Tied with ${pl.slice(0,-1).map(cs).join(', ')}</small>`:'';
    const card=c&&shown?cardHTML(c,{mark:true,anim:S.anim&&S.cont.includes(p)}):'<div class="hole"></div>';
    return `<div class="slot${S.phase==='result'&&S.winp===p?' win':''}${out?' out':''}"><span>${nm(p)}${early}</span>${card}</div>`;
  }).join('');
  return deck+bc+`<div class="plays">${slots}</div>`;
}
function meHTML(){
  const canPlay=S.phase==='play'||(S.phase==='tie'&&S.cont.includes(0));
  const live=['redraw','play','tie'].includes(S.phase);
  const hand=inPlay()?S.hands[0].map((c,i)=>cardHTML(c,{btn:true,i,mark:live,sel:S.sel===i,dis:!(S.phase==='redraw'||canPlay)})).join(''):'';
  let acts='';
  if(S.phase==='redraw')acts=`<button class="btn pri" data-a="swap"${S.sel==null?' disabled':''}>Swap selected card</button><button class="btn" data-a="keep">Keep my hand</button>`;
  if(S.phase==='result')acts=`<button class="btn pri" data-a="next">Next battle</button>`;
  return `<section class="me">${S.msg?`<p class="msg" aria-live="polite">${S.msg}</p>`:''}${hand?`<div class="hand">${hand}</div>`:''}${acts?`<div class="acts">${acts}</div>`:''}<div class="mine"><b>Your cards won</b><span class="pts">${score(S.won[0]||[]).t} this round</span></div><div class="pile">${pileHTML(0)}</div></section>`;
}
function sideHTML(){
  const rs=[...Array(CONFIG.rounds).keys()];
  const rows=ids().map(p=>`<tr><td>${nm(p)}</td>${rs.map(k=>{
    if(k<S.scores[p].length)return `<td>${S.scores[p][k]}</td>`;
    if(k===S.round-1&&inPlay())return `<td class="live">${score(S.won[p]).t}</td>`;
    return '<td></td>';
  }).join('')}<td><b>${total(p)}</b></td></tr>`).join('');
  const hist=S.hist.length?`<ul class="hist">${S.hist.map(h=>`<li>${h}</li>`).join('')}</ul>`:'<p class="note">Battles this round will show here.</p>';
  return `<div class="box"><h3>Scorecard</h3><div class="scroll"><table><thead><tr><th>Player</th>${rs.map(k=>`<th>R${k+1}</th>`).join('')}<th>Total</th></tr></thead><tbody>${rows}</tbody></table></div><p class="note">Italic numbers are this round so far.</p></div><div class="box"><h3>This round</h3>${hist}</div>`;
}
function render(){
  const pan=!inPlay();
  app.innerHTML=topHTML()+`<section class="seats">${ids().slice(1).map(seatHTML).join('')}</section><section class="center${pan?' pan':''}">${centerHTML()}</section>`+meHTML();
  side.innerHTML=sideHTML();
  S.anim=false;
}

/* ---------- clicks ---------- */
app.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b||b.disabled||!S)return;
  const a=b.dataset.a;
  if(a==='card'){
    const i=+b.dataset.i;
    if(S.phase==='redraw'){S.sel=S.sel===i?null:i;return render()}
    if(S.phase==='play'||(S.phase==='tie'&&S.cont.includes(0)))return humanPlay(i);
    return;
  }
  if(a==='swap'&&S.phase==='redraw'&&S.sel!=null&&S.deck.length){S.hands[0].splice(S.sel,1);S.hands[0].push(S.deck.pop());S.sel=null;S.ri++;return runRedraw()}
  if(a==='keep'&&S.phase==='redraw'){S.sel=null;S.ri++;return runRedraw()}
  if(a==='next'&&S.phase==='result')return nextBattle();
  if(a==='round'&&S.phase==='roundEnd')return nextRound();
  if(a==='rps'&&S.phase==='rps')return throwRps(+b.dataset.v);
  if(a==='opp'){S.cfg.n=+b.dataset.v;return render()}
  if(a==='steal'){S.cfg.steal=!S.cfg.steal;return render()}
  if(a==='new')return newGame(S.cfg.n,S.cfg.steal);
});

newGame(CONFIG.defaultOpponents+1,CONFIG.defaultSteal);
}
