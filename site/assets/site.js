/* Christmas Clash — shared site effects: snow, music, live data */
(function(){
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- falling snow + glowing motes ---------- */
const cv=document.getElementById('snow');
if(cv&&!RM){const x=cv.getContext('2d');let W,H,fl=[],dpr=Math.min(2,devicePixelRatio||1);
 const size=()=>{W=innerWidth;H=innerHeight;cv.width=W*dpr;cv.height=H*dpr;cv.style.width=W+'px';cv.style.height=H+'px';x.setTransform(dpr,0,0,dpr,0,0);
  const n=Math.round(Math.min(140,W*H/9000));fl=Array.from({length:n},()=>mk(1))};
 const C=['255,255,255','255,210,74','164,60,255','74,242,255'];
 const mk=r=>({x:Math.random()*W,y:r?Math.random()*H:-10,r:Math.random()*2.4+.6,s:Math.random()*.6+.25,w:Math.random()*6.28,c:Math.random()<.82?C[0]:C[1+(Math.random()*3|0)]});
 let last=0;const tick=t=>{const dt=Math.min(50,t-last)/16.7;last=t;x.clearRect(0,0,W,H);
  for(const f of fl){f.y+=f.s*dt*(1+f.r*.3);f.w+=.02*dt;f.x+=Math.sin(f.w)*.4*dt;if(f.y>H+10){Object.assign(f,mk(0))}
   x.beginPath();x.fillStyle='rgba('+f.c+','+(f.c==C[0]?.75:.9)+')';x.shadowBlur=f.c==C[0]?0:10;x.shadowColor='rgba('+f.c+',1)';x.arc(f.x,f.y,f.r,0,6.283);x.fill()}
  if(!document.hidden)requestAnimationFrame(tick)};
 size();addEventListener('resize',size);requestAnimationFrame(tick);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){last=performance.now();requestAnimationFrame(tick)}})}

/* ---------- background music (Jingle Bells, public domain) ---------- */
const btn=document.getElementById('music');let AC,G,on=false,timer=0,nextT=0,step=0;
const N={C4:261.63,D4:293.66,E4:329.63,F4:349.23,G4:392,A4:440,B4:493.88,C5:523.25,D5:587.33,E5:659.25,F5:698.46,G5:783.99,A3:220,G3:196,F3:174.61,C3:130.81,D3:146.83,E3:164.81};
const MEL='E5 1,E5 1,E5 2,E5 1,E5 1,E5 2,E5 1,G5 1,C5 1.5,D5 .5,E5 4,F5 1,F5 1,F5 1.5,F5 .5,F5 1,E5 1,E5 1,E5 .5,E5 .5,E5 1,D5 1,D5 1,E5 1,D5 2,G5 2,E5 1,E5 1,E5 2,E5 1,E5 1,E5 2,E5 1,G5 1,C5 1.5,D5 .5,E5 4,F5 1,F5 1,F5 1.5,F5 .5,F5 1,E5 1,E5 1,E5 .5,E5 .5,G5 1,G5 1,F5 1,D5 1,C5 4'.split(',').map(s=>{const[a,b]=s.split(' ');return[N[a],+b]});
const BASS=['C3','G3','C3','G3','C3','G3','C3','G3','F3','C3','F3','C3','D3','G3','D3','G3','C3','G3','C3','G3','C3','G3','C3','G3','F3','C3','F3','C3','G3','G3','C3','C3'];
const BEAT=.27;
function note(f,t,d,type,v){const o=AC.createOscillator(),g=AC.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+.015);g.gain.exponentialRampToValueAtTime(.0008,t+d*.95);o.connect(g);g.connect(G);o.start(t);o.stop(t+d)}
function bell(t){const o=AC.createOscillator(),g=AC.createGain();o.type='sine';o.frequency.value=2093;g.gain.setValueAtTime(.05,t);g.gain.exponentialRampToValueAtTime(.0005,t+.25);o.connect(g);g.connect(G);o.start(t);o.stop(t+.3)}
let bT=0,bi=0;
function sched(){while(nextT<AC.currentTime+.6){const[f,b]=MEL[step%MEL.length],d=b*BEAT;note(f,nextT,d,'square',.05);note(f/2,nextT,d,'triangle',.06);nextT+=d;step++}
 while(bT<AC.currentTime+.6){note(N[BASS[bi%BASS.length]],bT,BEAT*1.8,'triangle',.12);bell(bT);bT+=2*BEAT;bi++}}
function start(){try{if(!AC){AC=new(window.AudioContext||window.webkitAudioContext)();G=AC.createGain();G.gain.value=.55;G.connect(AC.destination)}AC.resume();nextT=bT=AC.currentTime+.1;step=bi=0;clearInterval(timer);timer=setInterval(sched,150);sched()}catch(e){}}
function stop(){clearInterval(timer);timer=0;if(AC)AC.suspend()}
function set(v){on=v;if(btn){btn.setAttribute('aria-pressed',v);btn.title=v?'Music on':'Music off'}try{localStorage.setItem('cclash.site.music',v?'1':'0')}catch(e){}v?start():stop()}
if(btn){btn.onclick=()=>set(!on);let want=false;try{want=localStorage.getItem('cclash.site.music')=='1'}catch(e){}
 if(want){btn.setAttribute('aria-pressed','true');const go=()=>{removeEventListener('pointerdown',go);removeEventListener('keydown',go);if(btn.getAttribute('aria-pressed')=='true'&&!on)set(true)};addEventListener('pointerdown',go);addEventListener('keydown',go)}}
document.addEventListener('visibilitychange',()=>{if(!on)return;document.hidden?stop():start()});

/* ---------- live data from the game server ---------- */
const CFG=window.CCLASH_CONFIG||{};
window.CC={
 esc:s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
 ok:!!(CFG.url&&CFG.key),
 rpc:async(fn,a)=>{const r=await fetch(CFG.url.replace(/\/$/,'')+'/rest/v1/rpc/'+fn,{method:'POST',headers:{apikey:CFG.key,Authorization:'Bearer '+CFG.key,'Content-Type':'application/json'},body:JSON.stringify(a||{})});if(!r.ok)throw Error('HTTP '+r.status);return r.json()},
 ago:t=>{const s=Math.max(0,(Date.now()-new Date(t))/1000);return s<60?'just now':s<3600?Math.floor(s/60)+'m ago':s<86400?Math.floor(s/3600)+'h ago':Math.floor(s/86400)+'d ago'},
 name:i=>({0:'Archangel'})[i]||'Fighter '+String(i+1).padStart(2,'0'),
 status:{menu:'In the menu',queue:'Looking for a Quick Match',lobby:'In an online room',playing:'In a match'}
};
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
