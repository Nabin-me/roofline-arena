import {createArena} from './combat.js';
import {drawCards} from './upgrades.js';

const $=id=>document.getElementById(id);
const [canvas,overlay,sound,pause]=['arena','overlay','sound','pause'].map($);
let audioOn=true, audio, heldPause=false, overlayType='', choices=[], best=0, lastState, engine;
try {best=Number(localStorage.getItem('roofline-best'))||0;audioOn=localStorage.getItem('roofline-sound')!=='off'}catch{}
function unlock(){
 if(!audioOn)return;
 try{audio ||= new (window.AudioContext||window.webkitAudioContext)();if(audio.state!=='running')audio.resume().catch(()=>{})}catch{}
}
document.addEventListener('pointerdown',unlock,{capture:true,passive:true});
function blip(f,to,dur,amp,type='triangle',offset=0){
 if(!audioOn||audio?.state!=='running')return;
 const t=audio.currentTime+offset,o=audio.createOscillator(),g=audio.createGain();
 o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(to,t+dur);
 g.gain.setValueAtTime(.001,t);g.gain.exponentialRampToValueAtTime(amp,t+.008);g.gain.exponentialRampToValueAtTime(.001,t+dur);
 o.connect(g).connect(audio.destination);o.start(t);o.stop(t+dur+.006);o.onended=()=>{o.disconnect();g.disconnect()};
}
function soundLabel(){
 sound.querySelector('span').textContent=audioOn?'ON':'OFF';sound.setAttribute('aria-pressed',String(audioOn));
}
soundLabel();
sound.onclick=()=>{audioOn=!audioOn;try{localStorage.setItem('roofline-sound',audioOn?'on':'off')}catch{};soundLabel();unlock();if(audioOn)blip(430,720,.12,.06)};
let heldSoundStart=-10,hitOrdinal=0;
function tone(type,data={}){
 const c=Math.min(14,data.combo||1);
 if(type==='dash'){heldSoundStart=audio?.currentTime??-10;hitOrdinal=0;blip(250,54,.14,.16,'sawtooth')}
 if(type==='hit'){const offset=(audio?.currentTime??0)-heldSoundStart<.09?Math.min(.072,hitOrdinal++*.018):0;blip(275+c*52,420+c*62,.14,.14,'triangle',offset);blip(90,42,.12,.105,'sine',offset)}
 if(type==='reset')blip(640,1070,.08,.045,'sine',.035);
 if(type==='hurt')blip(126,35,.25,.18,'sawtooth');
 if(type==='clear'||type==='upgrade') [350,480,695].forEach((f,i)=>blip(f,f*1.04,.23,.05,'triangle',i*.06));
}
const keyState={};
const put=(id,value)=>{if(keyState[id]!==value){$(id).textContent=value;keyState[id]=value}};
const pad=(n,len=2)=>String(n).padStart(len,'0');
function onState(s){
 lastState=s;
 put('wave',pad(s.wave));put('remaining',pad(s.remaining??0));put('score',pad(s.score,4));
 put('combo',s.combo>1?'×'+s.combo:'');
 put('dash-status',s.aiming?'BULLET TIME':s.cooldown>0?'RECHARGING':'DASH READY');
 const health=`${s.hp}/${s.maxHp}`;
 if(keyState.health!==health){
   keyState.health=health;
   $('health').replaceChildren(...Array.from({length:s.maxHp},(_,i)=>Object.assign(document.createElement('i'),{className:i<s.hp?'on':''})));
   $('health').setAttribute('aria-label',`Integrity ${s.hp} of ${s.maxHp}`);
 }
}
function show(type,html){
 overlayType=type;overlay.innerHTML=html;overlay.hidden=false;
 overlay.querySelector('button')?.focus({preventScroll:true});
}
function hide(){overlayType='';overlay.hidden=true;overlay.replaceChildren()}
function choose(i){
 const card=choices[i];if(!card||overlayType!=='upgrade')return;
 hide();engine.chooseUpgrade(card.id);choices=[];
}
function onWaveClear(s){
 choices=drawCards(s.upgrades||{});
 show('upgrade',`<div class="modal"><div class="eyebrow">WAVE ${pad(s.wave)} CLEARED</div><h2>CHOOSE A SIGIL</h2><p>Pick one upgrade to jump straight into the next wave.</p>
 <div class="cards">${choices.map((c,i)=>`<button class="card" type="button" data-i="${i}" style="--card:${c.color}"><img class="art" src="${c.art}" alt=""><span class="card-info"><small>${pad(i+1)} / ${c.arcana}</small><strong>${c.name}</strong><span class="desc">${c.description}</span></span></button>`).join('')}</div></div>`);
 overlay.querySelectorAll('.card').forEach((b,i)=>{
   b.onclick=()=>choose(i);
   let pt;
   b.onpointerdown=e=>{if(e.pointerType==='touch')pt=[e.pointerId,e.clientX,e.clientY]};
   b.onpointercancel=()=>{pt=null};
   b.onpointerup=e=>{if(pt?.[0]===e.pointerId&&Math.hypot(e.clientX-pt[1],e.clientY-pt[2])<=10){e.preventDefault();pt=null;choose(i)}else pt=null};
 });
}
function onDeath(s){
 if(s.score>best){best=s.score;try{localStorage.setItem('roofline-best',String(best))}catch{}}
 const r=s.wave>=8?4:s.wave>=5?3:s.wave>=3?2:1;
 show('death',`<div class="modal"><img class="badge" src="assets/rank-${r}.webp" alt=""><div class="eyebrow">RUN ENDED / RANK ${['','I','II','III','IV'][r]}</div><h2>LINE CUT</h2><p>Wave ${s.wave} · ${s.kills} kills · ${s.score} score · Best ${best}</p><button class="action" type="button">RETRY</button></div>`);
 overlay.querySelector('button').onclick=()=>{hide();engine.restart()};
}
function togglePause(){
 if(overlayType&&overlayType!=='pause')return;
 heldPause=!heldPause;engine.setPaused(heldPause);
 pause.setAttribute('aria-pressed',String(heldPause));
 if(heldPause){show('pause','<div class="modal"><div class="eyebrow">LIVE FEED HELD</div><h2>PAUSED</h2><p>Pick up at the same spot.</p><button class="action" type="button">RESUME</button></div>');overlay.querySelector('button').onclick=togglePause}
 else hide();
}
pause.onclick=togglePause;
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){togglePause();return}
 if(overlayType==='upgrade'&&['1','2','3'].includes(e.key)){e.preventDefault();choose(Number(e.key)-1)}
});
engine=createArena(canvas,{onState,onEvent:tone,onWaveClear,onDeath});
