const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const KEYS={coins:'whx_coins',gems:'whx_gems',name:'whx_name',wins:'whx_wins',level:'whx_level',room:'whx_room',season:'whx_season'};
const state={
  coins:+(localStorage.getItem(KEYS.coins)||125800),
  gems:+(localStorage.getItem(KEYS.gems)||240),
  name:localStorage.getItem(KEYS.name)||'Walid',
  wins:+(localStorage.getItem(KEYS.wins)||12),
  level:+(localStorage.getItem(KEYS.level)||17),
  season:+(localStorage.getItem(KEYS.season)||50),
  roomCode:localStorage.getItem(KEYS.room)||'',
  roomMembers:[],
  roomMessages:[
    {from:'Walid',text:'ها رابح في اللعبة!'},
    {from:'Walid',text:'حظًا موفقًا!'},
    {from:'AI',text:'ممتاز جدًا'}
  ],
  mic:false,
  roomPeer:'peer-'+Math.random().toString(36).slice(2,7),
  bc:null,
  chess:{game:null,mode:'ai',selected:null,moves:[],last:[]},
  ludo:{turn:0,last:1,pos:[0,0,0,0],colors:['الأحمر','الأصفر','الأخضر','الأزرق']},
  cards:{pot:1200,stake:150,hand:['7♥','10♣','9♥','8♣'],table:['9♥','4♠','★'],mode:'virtual'}
};
const pieceMap={p:'♟',r:'♜',n:'♞',b:'♝',q:'♛',k:'♚',P:'♙',R:'♖',N:'♘',B:'♗',Q:'♕',K:'♔'};
let audioCtx=null, analyser=null, micStream=null, raf=0;

function save(){
  localStorage.setItem(KEYS.coins,state.coins);
  localStorage.setItem(KEYS.gems,state.gems);
  localStorage.setItem(KEYS.name,state.name);
  localStorage.setItem(KEYS.wins,state.wins);
  localStorage.setItem(KEYS.level,state.level);
  localStorage.setItem(KEYS.room,state.roomCode||'');
  localStorage.setItem(KEYS.season,state.season);
}
function fmt(n){return Number(n).toLocaleString('ar-EG')}
function toast(m){alert(m)}
function renderTop(){
  $('#coinsOut').textContent=fmt(state.coins); $('#gemsOut').textContent=fmt(state.gems);
  $('#topName').textContent=state.name; $('#chatMeName').textContent=state.name;
  $('#levelOut').textContent=state.level;
  $('#topMeta').textContent=state.mic?'الميكروفون يعمل':'نسخة مطور فاخرة';
  $('#roomBadge').textContent=state.roomCode?`غرفة ${state.roomCode}`:'لا غرفة';
  $('#roomCodeOut').textContent=state.roomCode||'—';
  $('#roomCountOut').textContent=state.roomMembers.length||1;
  $('#passText').textContent=`${Math.min(40,state.wins+12)} / 40 • 29d`;
  $('#passFill').style.width=`${Math.max(12,Math.min(100,state.season))}%`;
  $('#seasonText').textContent=`${state.season} / 100`;
  $('#seasonFill').style.width=`${state.season}%`;
}
function showScreen(id,btn){$$('.screen').forEach(s=>s.classList.remove('active'));const el=document.getElementById(id);if(el)el.classList.add('active');$$('.nav button').forEach(b=>b.classList.remove('active'));const navBtn=btn||document.querySelector(`.nav button[data-screen="${id}"]`);if(navBtn)navBtn.classList.add('active')}
function boot(){let p=0;const bar=$('#bootBar');const t=setInterval(()=>{p+=8;bar.style.width=Math.min(100,p)+'%';if(p>=100){clearInterval(t);setTimeout(()=>$('#boot').classList.add('hidden'),280)}},110)}
function fillDemo(){ $('#loginName').value='Walid'; $('#loginId').value='tester1@warhex.local'; $('#loginPass').value='demo-only'; }
function login(){state.name=$('#loginName').value.trim()||'Walid';save();renderTop();showScreen('home');toast('تم تسجيل الدخول بنجاح')}

function claimDaily(){state.coins+=250; state.gems+=5; state.season=Math.min(100,state.season+4); state.level=Math.min(40,state.level+1); save(); renderTop(); toast('تم استلام المكافأة اليومية')} 
function claimWeekly(){state.coins+=1200; state.gems+=25; state.season=Math.min(100,state.season+10); save(); renderTop(); toast('تم استلام المكافأة الأسبوعية')}
function claimSeason(){state.coins+=2500; state.gems+=60; state.season=Math.min(100,state.season+15); save(); renderTop(); toast('تم تفعيل / استلام المكافأة الموسمية')}
function claimInviteReward(){state.coins+=200; save(); renderTop(); toast('أُضيفت 200 عملة')} 
function buyPack(type,amount){if(type==='gems') state.gems+=amount; else state.coins+=amount; save(); renderTop(); toast('تم الشراء داخل النموذج الأولي')}

function renderMembers(){
  const wrap=$('#memberList');
  const list=state.roomMembers.length?state.roomMembers:[{id:state.roomPeer,name:state.name,mic:state.mic,local:true}];
  wrap.innerHTML=list.map(m=>`<div class="member"><div class="row"><div class="small-avatar ${m.ai?'ai':''}" style="width:40px;height:40px;font-size:18px">${m.local?'👤':'👥'}</div><div><b>${m.name}</b><div class="sub">${m.id}</div></div></div><div class="wallet">${m.mic?'🎙️':'🔇'}</div></div>`).join('');
}
function attachRoom(code){
  if(state.bc){try{state.bc.close()}catch(e){}}
  state.roomCode=code; state.roomMembers=[{id:state.roomPeer,name:state.name,mic:state.mic,local:true}];
  state.bc=new BroadcastChannel('warhex-'+code);
  state.bc.onmessage=e=>handleRoomEvent(e.data);
  sendRoomEvent({type:'join',id:state.roomPeer,name:state.name,mic:state.mic});
  save(); renderTop(); renderMembers();
}
function sendRoomEvent(data){ if(state.bc) state.bc.postMessage(data); }
function handleRoomEvent(data){
  if(!data || data.id===state.roomPeer && data.type!=='sync-request') return;
  if(data.type==='join'){
    if(!state.roomMembers.find(x=>x.id===data.id)) state.roomMembers.push({id:data.id,name:data.name,mic:!!data.mic});
    sendRoomEvent({type:'sync-state',id:state.roomPeer,name:state.name,mic:state.mic,members:state.roomMembers,messages:state.roomMessages.slice(-20)});
  }
  if(data.type==='sync-state'){
    if(!state.roomMembers.find(x=>x.id===data.id)) state.roomMembers.push({id:data.id,name:data.name,mic:!!data.mic});
    if(Array.isArray(data.members)) data.members.forEach(m=>{ if(!state.roomMembers.find(x=>x.id===m.id)) state.roomMembers.push(m); });
    if(Array.isArray(data.messages) && data.messages.length>state.roomMessages.length) state.roomMessages=data.messages;
  }
  if(data.type==='leave'){ state.roomMembers=state.roomMembers.filter(x=>x.id!==data.id); }
  if(data.type==='chat'){ state.roomMessages.push({from:data.name,text:data.text,peer:true}); }
  if(data.type==='mic'){ const m=state.roomMembers.find(x=>x.id===data.id); if(m) m.mic=!!data.mic; }
  renderMembers(); renderChat(); renderTop();
}
function createRoom(){ const code='WARHEX-'+Math.random().toString(36).slice(2,7).toUpperCase(); $('#roomInput').value=code; attachRoom(code); showScreen('rooms'); toast('تم إنشاء الغرفة')}
function joinRoom(){ const code=($('#roomInput').value||'').trim().toUpperCase(); if(!code) return toast('أدخل كود الغرفة'); attachRoom(code); showScreen('rooms'); toast('تم الانضمام للغرفة')}
function copyRoomCode(){ if(!state.roomCode) return toast('لا توجد غرفة'); navigator.clipboard?.writeText(state.roomCode); toast('تم نسخ الكود') }
window.addEventListener('beforeunload',()=>sendRoomEvent({type:'leave',id:state.roomPeer}));

function renderChat(){
  const wrap=$('#chatLog');
  wrap.innerHTML=state.roomMessages.slice(-40).map(m=>`<div class="msg ${m.from===state.name?'mine':'other'}"><div class="bubble ${m.from===state.name?'mine':'other'}"><b>${m.from}</b><div>${m.text}</div></div></div>`).join('');
  wrap.scrollTop=wrap.scrollHeight;
  const peer=state.roomMembers.find(m=>m.id!==state.roomPeer);
  $('#chatPeerName').textContent=peer?peer.name:'AI';
  $('#peerStatus').textContent=peer?(peer.mic?'الميكروفون مفتوح':'داخل الغرفة'):'جاهز';
}
function quickReply(t){ $('#chatInput').value=t; sendChat(); }
function sendChat(){ const input=$('#chatInput'); const text=input.value.trim(); if(!text) return; state.roomMessages.push({from:state.name,text}); sendRoomEvent({type:'chat',id:state.roomPeer,name:state.name,text}); input.value=''; renderChat(); }

async function toggleMic(){
  if(state.mic){ stopMic(); return; }
  if(!navigator.mediaDevices?.getUserMedia) return toast('المتصفح لا يدعم الميكروفون');
  try{
    micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
    audioCtx=new (window.AudioContext||window.webkitAudioContext)();
    analyser=audioCtx.createAnalyser(); analyser.fftSize=256;
    audioCtx.createMediaStreamSource(micStream).connect(analyser);
    state.mic=true; $('#micBtn').textContent='⏹️'; sendRoomEvent({type:'mic',id:state.roomPeer,mic:true}); renderTop(); renderMembers();
    const buf=new Uint8Array(analyser.frequencyBinCount); const fill=$('#micMeter');
    const loop=()=>{ if(!analyser) return; analyser.getByteFrequencyData(buf); const avg=buf.reduce((a,b)=>a+b,0)/buf.length; fill.style.width=Math.max(4,Math.min(100,avg/1.6))+'%'; raf=requestAnimationFrame(loop)}; loop();
  }catch(e){ toast('تعذر تشغيل الميكروفون') }
}
function stopMic(){ cancelAnimationFrame(raf); raf=0; if(micStream) micStream.getTracks().forEach(t=>t.stop()); if(audioCtx) audioCtx.close().catch(()=>{}); micStream=null; audioCtx=null; analyser=null; $('#micMeter').style.width='0%'; state.mic=false; $('#micBtn').textContent='🎙️'; sendRoomEvent({type:'mic',id:state.roomPeer,mic:false}); renderTop(); renderMembers(); }

function renderLudo(){
  $('#ludoTurn').textContent='دور '+state.ludo.colors[state.ludo.turn]; $('#ludoDice').textContent='🎲 '+state.ludo.last; $('#ludoLast').textContent=state.ludo.last;
  $('#lr').textContent=state.ludo.pos[0]+' / 30'; $('#ly').textContent=state.ludo.pos[1]+' / 30'; $('#lg').textContent=state.ludo.pos[2]+' / 30'; $('#lb').textContent=state.ludo.pos[3]+' / 30';
  $('#ludoMode').textContent=state.roomCode?'Room Match':'Local 4P';
}
function resetLudo(){ state.ludo={turn:0,last:1,pos:[0,0,0,0],colors:state.ludo.colors}; renderLudo(); }
function rollLudo(){ const d=Math.floor(Math.random()*6)+1; state.ludo.last=d; const i=state.ludo.turn; state.ludo.pos[i]=Math.min(30,state.ludo.pos[i]+d); if(state.ludo.pos[i]>=30){ state.coins+=150; state.gems+=3; toast('فاز '+state.ludo.colors[i]); resetLudo(); save(); renderTop(); return; } state.ludo.turn=(state.ludo.turn+1)%4; renderLudo(); }

function renderCards(){
  $('#cardsPot').textContent=fmt(state.cards.pot); $('#roundStake').textContent=fmt(state.cards.stake);
  $('#tableCards').innerHTML=state.cards.table.map(c=>`<div class="p-card ${c==='★'?'back':''}">${c==='★'?'★':c}</div>`).join('');
  $('#handCards').innerHTML=state.cards.hand.map(c=>`<div class="p-card">${c}</div>`).join('');
}
function resetCards(){ state.cards={pot:1200,stake:150,hand:['7♥','10♣','9♥','8♣'],table:['9♥','4♠','★'],mode:'virtual'}; renderCards(); }
function drawCard(){ const deck=['A♠','K♥','Q♦','J♣','10♠','9♦','8♣','7♥']; const card=deck[Math.floor(Math.random()*deck.length)]; state.cards.hand[Math.floor(Math.random()*state.cards.hand.length)]=card; state.cards.pot+=75; state.coins+=40; renderCards(); save(); renderTop(); toast('تم سحب '+card) }
function checkCards(){ state.cards.stake+=50; renderCards(); toast('CHECK')} 
function raiseCards(){ state.cards.stake+=500; state.cards.pot+=500; renderCards(); toast('RAISE 500') }

function startChess(mode='ai'){ state.chess.game=new Chess(); state.chess.mode=mode; state.chess.selected=null; state.chess.moves=[]; state.chess.last=[]; $('#chessMode').textContent=mode==='ai'?'VS AI':'Local'; showScreen('chess'); renderChess(); }
function chessSquares(){ const files=['a','b','c','d','e','f','g','h']; const out=[]; for(let r=8;r>=1;r--) for(let f=0;f<8;f++) out.push(files[f]+r); return out; }
function renderChess(){ const g=state.chess.game; if(!g) return; const board=$('#board'); board.innerHTML=chessSquares().map((sq,idx)=>{ const p=g.get(sq); const piece=p?pieceMap[p.color==='w'?p.type.toUpperCase():p.type]:''; const light=((Math.floor(idx/8)+(idx%8))%2===0)?'l':'d'; const sel=state.chess.selected===sq?'sel':''; const mv=state.chess.moves.includes(sq)?'mv':''; const last=state.chess.last.includes(sq)?'last':''; return `<div class="sq ${light} ${sel} ${mv} ${last}" data-sq="${sq}">${piece}</div>` }).join('');
  $$('#board .sq').forEach(el=>el.onclick=()=>clickChess(el.dataset.sq));
  $('#chessStatus').textContent=g.in_checkmate()?`كش مات — الفائز ${g.turn()==='w'?'الأسود':'الأبيض'}`:g.in_draw()?'تعادل':g.in_check()?`كش على ${g.turn()==='w'?'الأبيض':'الأسود'}`:`الدور على ${g.turn()==='w'?'الأبيض':'الأسود'}`;
}
function clickChess(sq){ const g=state.chess.game; if(!g||g.game_over()) return; const piece=g.get(sq); const turn=g.turn();
  if(state.chess.selected && state.chess.moves.includes(sq)){
    const mv=g.move({from:state.chess.selected,to:sq,promotion:'q'});
    if(mv){ state.chess.last=[mv.from,mv.to]; state.chess.selected=null; state.chess.moves=[]; if(mv.captured) state.coins+=25; if(g.in_checkmate()){ state.coins+=300; state.gems+=10; state.wins++; state.level=Math.min(40,state.level+1); save(); renderTop(); } renderChess(); if(state.chess.mode==='ai'&&g.turn()==='b'&&!g.game_over()) setTimeout(aiChess,280); }
    return;
  }
  if(piece && piece.color===turn){ state.chess.selected=sq; state.chess.moves=g.moves({square:sq,verbose:true}).map(m=>m.to); } else { state.chess.selected=null; state.chess.moves=[]; }
  renderChess();
}
function aiChess(){ const g=state.chess.game; const moves=g.moves({verbose:true}); if(!moves.length) return; const v={p:1,n:3,b:3,r:5,q:9,k:99}; let best=moves[0],score=-1e9; for(const m of moves){ let s=Math.random(); if(m.captured) s+=(v[m.captured]||0)*10; if(['e4','d4','e5','d5'].includes(m.to)) s+=1; if(s>score){score=s; best=m;} } const mv=g.move(best); state.chess.last=[mv.from,mv.to]; if(mv.captured) state.coins+=25; save(); renderTop(); renderChess(); }
function undoChess(){ const g=state.chess.game; if(!g) return; if(state.chess.mode==='ai'){g.undo();g.undo();} else g.undo(); state.chess.selected=null; state.chess.moves=[]; state.chess.last=[]; renderChess(); }
function hintChess(){ const g=state.chess.game; const moves=g.moves({verbose:true}); if(!moves.length) return toast('لا توجد حركة'); const m=moves.find(x=>x.captured)||moves[Math.floor(Math.random()*moves.length)]; toast(`اقتراح: ${m.from} → ${m.to}`) }

function init(){
  if('serviceWorker' in navigator){ navigator.serviceWorker.register('./sw.js').catch(()=>{}); }
  boot(); fillDemo(); renderTop(); renderMembers(); renderChat(); renderLudo(); renderCards(); startChess('ai'); showScreen('auth');
}
init();