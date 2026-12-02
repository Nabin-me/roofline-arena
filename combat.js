// All motion is rendered in real time. World units keep hitboxes and dash lengths
// consistent across aspect ratios; pointer coordinates use the canvas CSS rect.
import {dashPath, dashMods, chainTargets} from './upgrades.js';
const PI=Math.PI, TAU=PI*2, clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), lerp=(a,b,t)=>a+(b-a)*t;
const D=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y), ang=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const unit=a=>({x:Math.cos(a),y:Math.sin(a)}), C={aqua:'#6dfdeb',white:'#f0fff4',rose:'#ff626c',amber:'#ffbc6c',violet:'#b39cfa'};
function nearest(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);return {t,d:Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)}}
function poly(c,pts,fill,stroke,w=1){c.beginPath();c.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke()}}
function line(c,x,y,u,v,col,w=1){c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function arc(c,x,y,r,start,end,col,w=1){c.beginPath();c.arc(x,y,r,start,end);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function dot(c,x,y,r,col){c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,TAU);c.fill()}
export function createArena(canvas, opts={}){
 const ctx=canvas.getContext('2d',{alpha:false}),off=document.createElement('canvas'),bg=off.getContext('2d');
 const floor=new Image();floor.onload=paintRoof;floor.src=new URL('./assets/floor.webp',import.meta.url).href;
 let W=900,H=580,pixels=1,cssW=0,cssH=0, bounds={x:24,y:24,w:852,h:532};
 let enemies=[],shots=[],particles=[],trails=[],words=[],rings=[],decoys=[],beams=[],pathGhost=[];
 let recoil=0,sim=0,real=0,dtState=0,shake=0,freeze=0,damageFlash=0,entered=false,dead=false,held=null,tip=null;
 let wave=0,hp=4,score=0,kills=0,combo=0,comboTime=0,cd=0,grace=0,total=0,phase='playing',waveDelay=0;
 let load={},player={x:0,y:0,angle:0},serial=0,raf=0,prev=0,paused=false,aimAngle=0,alive=true;
 const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 let seed=8401;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296;
 const event=(type,data={})=>opts.onEvent?.(type,data);
 const snapshot=()=>({wave,hp,maxHp:4,score,kills,combo,remaining:enemies.filter(e=>e.alive).length,total,phase,cooldown:Math.max(0,cd),aiming:held!==null,upgrades:{...load},player:{x:player.x/W,y:player.y/H,angle:player.angle},enemies:enemies.filter(e=>e.alive).map(e=>({id:e.id,type:e.type,x:e.x/W,y:e.y/H,shield:e.shield,angle:e.angle})),dashRange:range(),width:W,height:H,paused});
 const updateState=()=>opts.onState?.(snapshot());
 function resize(){const rect=canvas.getBoundingClientRect();if(rect.width<2||rect.height<2)return;const oldW=W,oldH=H; cssW=rect.width;cssH=rect.height;const unitScale=Math.min(cssW,cssH)/580;W=cssW/unitScale;H=cssH/unitScale;
 const dpr=Math.min(1.7,window.devicePixelRatio||1,1800/Math.max(cssW,cssH));canvas.width=Math.round(cssW*dpr);canvas.height=Math.round(cssH*dpr);pixels=canvas.width/W;
 bounds={x:24,y:24,w:W-48,h:H-48};const sx=W/oldW,sy=H/oldH;for(const a of [player,...enemies,...decoys,...shots]){a.x*=sx;a.y*=sy;if(a.ox!=null){a.ox*=sx;a.oy*=sy}}if(tip){tip.x*=sx;tip.y*=sy}paintRoof();}
 function paintRoof(){if(!canvas.width||!W)return;off.width=canvas.width;off.height=canvas.height;let c=bg;c.setTransform(pixels,0,0,pixels,0,0);c.fillStyle='#101d24';c.fillRect(0,0,W,H);
 if(floor.complete&&floor.naturalWidth){const iw=floor.naturalWidth,ih=floor.naturalHeight,fit=Math.max(W/iw,H/ih);c.globalAlpha=.82;c.drawImage(floor,(W-iw*fit)/2,(H-ih*fit)/2,iw*fit,ih*fit);c.globalAlpha=1;c.fillStyle='rgba(4,14,23,.29)';c.fillRect(0,0,W,H);}
 else {let grad=c.createLinearGradient(0,0,W,H);grad.addColorStop(0,'#19333c');grad.addColorStop(.36,'#162832');grad.addColorStop(.8,'#26252d');grad.addColorStop(1,'#3a2b2c');c.fillStyle=grad;c.fillRect(0,0,W,H)}
 const gap=80;for(let i=-2;i<W/gap+2;i++){const x=i*gap;line(c,x,0,x,H,'rgba(0,8,14,.28)',2);line(c,x+1,0,x+1,H,'rgba(146,182,180,.07)',1)}for(let i=0;i<H/gap+1;i++)line(c,0,i*gap,W,i*gap,'rgba(141,175,175,.09)',1);
 // Embedded strips and four corner brackets place the fight on a physical stage.
 c.strokeStyle='rgba(129,200,181,.27)';c.lineWidth=1;c.strokeRect(13,13,W-26,H-26);
 for(const [x,y,sgx,sgy] of [[13,13,1,1],[W-13,13,-1,1],[13,H-13,1,-1],[W-13,H-13,-1,-1]]){line(c,x,y,x+sgx*31,y,'#7db3a6',2);line(c,x,y,x,y+sgy*16,'#7db3a6',2)}
 for(let y=50;y<H-40;y+=40){line(c,6,y,6,y+12,'rgba(90,217,193,.35)',2);line(c,W-6,y,W-6,y+12,'rgba(255,121,85,.35)',2)}
 c.fillStyle='rgba(184,214,200,.23)';c.font='bold 8px monospace';c.fillText('RF / 09',22,29);c.textAlign='right';c.fillText('SECTOR  •  K',W-25,H-22);c.textAlign='left';
 }
 function range(){return Math.min(540,Math.max(W,H)*.69)}
 function make(type,x,y,i){let e={type,x:clamp(x,40,W-40),y:clamp(y,40,H-40),r:type==='drone'?12:type==='shield'?18:17,angle:0,s:rand()*TAU,id:++serial,alive:true,shield:type==='shield',stun:0,timer:(type==='turret'?4.5:4.8)+rand()*2.6+i*.19,beam:null,flash:0};e.ox=e.x;e.oy=e.y;e.angle=ang(e,player);return e}
 function newWave(){wave++;phase='playing';dead=false;held=null;tip=null;cd=0;grace=1.35;combo=0;comboTime=0;waveDelay=0;shots=[];beams=[];decoys=[];
 player.x=W*.24;player.y=H*.55;player.angle=-.1;
 enemies=[];const n=Math.min(5+2*(wave-1),19);
 const start=[[.43,.52],[.54,.50],[.67,.48],[.63,.28],[.73,.72]];
 for(let i=0;i<n;i++){let pos,type;if(wave===1){pos=start[i];type=i===3?'turret':i===4?'shield':'drone'}else{let a=(i/n)*TAU+wave*.28;pos=[.54+.31*Math.cos(a),.50+.33*Math.sin(a)];type=i%5===3?'turret':i%4===2?'shield':'drone'}enemies.push(make(type,W*pos[0],H*pos[1],i))}
 total=n;event('wave',{wave});updateState();}
 function restart(){seed=8401;wave=0;hp=4;score=kills=0;load={};recoil=freeze=shake=damageFlash=0;real=sim=0;entered=false;particles=[];trails=[];words=[];rings=[];pathGhost=[];paused=false;newWave()}
 function chooseUpgrade(id){if(phase!=='upgrade'||!['ricochet','lightning','shockwave','ghost','twin'].includes(id))return false;load[id]=(load[id]||0)+1;hp=Math.min(4,hp+1);event('upgrade',{id});newWave();return true}
 function word(x,y,text,col,life=.65){words.push({x,y,text,col,life,max:life})}
 function ring(x,y,size,col,life=.3){rings.push({x,y,size,col,life,max:life})}
 function shatter(e,col,direction){for(let i=0;i<20;i++){let a=i<9?direction+(rand()-.5)*1.8:rand()*TAU,v=65+rand()*225,life=.22+rand()*.32;particles.push({x:e.x,y:e.y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,spin:(rand()-.5)*17,ang:a,r:1+rand()*4,col:i%6===0?C.white:col,life,max:life})}if(particles.length>320)particles.splice(0,particles.length-320)}
 function kill(e,dir){if(!e.alive)return false;e.alive=false;kills++;combo++;comboTime=2.3;score+=100+25*(combo-1);const col=e.type==='turret'?C.amber:e.type==='shield'?C.violet:C.rose;shatter(e,col,dir);ring(e.x,e.y,28,col);if(combo>1)word(e.x,e.y-20,'×'+combo,C.white);
 event('hit',{x:e.x/W,y:e.y/H,combo,type:e.type});return true}
 function damage(){if(grace>0||phase!=='playing')return;hp--;grace=1.3;combo=0;comboTime=0;shake=Math.max(shake,6);damageFlash=.22;ring(player.x,player.y,48,C.rose);event('hurt',{hp});if(hp<=0){phase='dead';held=null;tip=null;event('death',{score,wave});opts.onDeath?.(snapshot())}updateState()}
 function aimPath(){const angle=tip&&D(player,tip)>1?ang(player,tip):player.angle;return dashPath(player,unit(angle),range(),bounds,load)}
 function addTrail(a,b,col,w,life=.27){trails.push({a:{x:a.x,y:a.y},b:{x:b.x,y:b.y},col,w,life,max:life})}
 function fireDash(){if(cd>0||phase!=='playing'||paused)return;
 const points=aimPath(),mods=dashMods(load),first={...player};if(points.length<2)return;
 entered=true;recoil=.22;event('dash',{});let cut=0,primary=[],braced=false;
 for(let i=1;i<points.length;i++){const a=points[i-1],b=points[i],dir=ang(a,b),ux=Math.cos(dir),uy=Math.sin(dir);addTrail(a,b,C.aqua,12,.27);
 const sliceLanes=mods.twinOffset?[0,-mods.twinOffset,mods.twinOffset]:[0];
 for(const offset of sliceLanes){const v={x:a.x-uy*offset,y:a.y+ux*offset},w={x:b.x-uy*offset,y:b.y+ux*offset};if(offset)addTrail(v,w,C.violet,4,.3);
 const hits=enemies.filter(e=>e.alive).map(e=>({e,...nearest(e,v,w)})).filter(h=>h.d<h.e.r+8).sort((a,b)=>a.t-b.t);for(const {e} of hits){
 if(e.shield&&e.stun<=0&&Math.cos(dir-e.angle)<-.1){e.shield=false;e.stun=1.1;e.flash=.18;ring(e.x,e.y,30,C.violet);shatter({...e},'#a99dee',dir);word(e.x,e.y-19,'GUARD BREAK',C.violet);braced=true;continue}
 if(kill(e,dir)){cut++;primary.push(e)}}}
 player.angle=dir;
 }
 const end=points[points.length-1];player.x=end.x;player.y=end.y;
 if(mods.chainHops&&primary.length){const anchor=primary[primary.length-1];let last=anchor;
 for(const e of chainTargets(anchor,enemies.filter(e=>e.alive),mods.chainHops,mods.chainRange)){let mid={x:(last.x+e.x)/2+12,y:(last.y+e.y)/2-8};addTrail(last,mid,C.violet,4,.32);addTrail(mid,e,C.violet,4,.32);if(kill(e,ang(last,e)))cut++;last=e}}
 if(mods.slamRadius){ring(end.x,end.y,mods.slamRadius,C.amber,.4);for(const e of enemies)if(e.alive&&D(e,end)<mods.slamRadius+e.r&&kill(e,ang(end,e)))cut++}
 if(mods.decoySeconds)decoys.push({x:first.x,y:first.y,angle:player.angle,life:mods.decoySeconds,max:mods.decoySeconds});
 pathGhost=points.map(p=>({x:p.x,y:p.y}));cd=cut?0:braced?.18:.55;grace=Math.max(grace,.14);
 if(cut||braced){freeze=.045;shake=Math.max(shake,cut?5+Math.min(cut,4)*1.4:4);if(cut)event('reset',{count:cut,combo})}
 else shake=Math.max(shake,2);
 if(!enemies.some(e=>e.alive)){phase='clearing';waveDelay=.45;shots=[];event('clear',{wave})}
 updateState();}
 function point(e){const r=canvas.getBoundingClientRect();return{x:clamp((e.clientX-r.left)/r.width*W,0,W),y:clamp((e.clientY-r.top)/r.height*H,0,H)}}
 function down(e){if(held!==null||paused||phase!=='playing'||e.button>0)return;e.preventDefault();canvas.setPointerCapture?.(e.pointerId);held=e.pointerId;tip=point(e);entered=true;event('aim',{});updateState()}
 function move(e){if(held!==e.pointerId)return;e.preventDefault();tip=point(e)}
 function up(e){if(held!==e.pointerId)return;e.preventDefault();tip=point(e);fireDash();held=null;tip=null;updateState()}
 function cancel(e){if(e&&e.pointerId!==undefined&&e.pointerId!==held)return;held=null;tip=null}
 const handlers={pointerdown:down,pointermove:move,pointerup:up,pointercancel:cancel,lostpointercapture:cancel};for(const [k,v] of Object.entries(handlers))canvas.addEventListener(k,v,{passive:false});canvas.style.touchAction='none';
 function tick(dt){if(phase!=='playing')return;sim+=dt;grace=Math.max(0,grace-dt);comboTime-=dt;if(comboTime<=0)combo=0;
 const target=decoys.length?decoys[decoys.length-1]:player;
 for(const e of enemies){if(!e.alive)continue;e.flash=Math.max(0,e.flash-dt);e.stun=Math.max(0,e.stun-dt);if(e.stun>0)continue;if(!entered){e.x=e.ox+Math.cos(sim*1.3+e.s)*2.6;e.y=e.oy+Math.sin(sim*1.25+e.s)*2.6;continue}const ta=ang(e,target),dist=D(e,target),turn=Math.atan2(Math.sin(ta-e.angle),Math.cos(ta-e.angle));e.angle+=clamp(turn,-dt*2.1,dt*2.1);
 if(e.type!=='turret'){const speed=(e.type==='shield'?11:13)+Math.min(wave,9)*2;
 if(dist>e.r+14){e.x+=Math.cos(ta)*speed*dt;e.y+=Math.sin(ta)*speed*dt}if(entered&&dist<e.r+11&&target===player){damage();e.x-=Math.cos(ta)*21;e.y-=Math.sin(ta)*21}}
 if(!entered)continue;e.timer-=dt;
 if(e.type==='turret'){if(!e.beam&&e.timer<1.05)e.beam={a:ta};if(e.timer<=0){const u=unit(e.beam?.a??ta),b={x:e.x+u.x*2500,y:e.y+u.y*2500};beams.push({a:{x:e.x,y:e.y},b,col:C.amber,life:.18,max:.18});if(nearest(player,e,b).d<12)damage();e.timer=Math.max(2.1,4.4-wave*.14)+rand();e.beam=null}}
 else if(e.type==='drone'&&e.timer<=0){const u=unit(ta),v=92+Math.min(wave,9)*6;shots.push({x:e.x,y:e.y,vx:u.x*v,vy:u.y*v,life:7});e.timer=3.5+rand()*2}
 e.x=clamp(e.x,bounds.x,W-bounds.x);e.y=clamp(e.y,bounds.y,H-bounds.y);
 }
 for(const s of shots){s.x+=s.vx*dt;s.y+=s.vy*dt;s.life-=dt;if(D(s,player)<11){s.life=0;damage()}}
 shots=shots.filter(s=>s.life>0&&s.x>0&&s.y>0&&s.x<W&&s.y<H);decoys=decoys.filter(d=>(d.life-=dt)>0);}
 function body(c,e){const {x,y,type}=e;const col=type==='turret'?C.amber:type==='shield'?C.violet:C.rose;const bob=type==='drone'?Math.sin(sim*3+e.s)*1.4:0;
 c.save();c.translate(x+2,y+6);c.scale(1,.53);dot(c,0,0,type==='drone'?17:22,'rgba(1,7,15,.75)');c.restore();
 c.save();c.translate(x,y+bob);c.rotate(e.angle);
 if(type==='drone'){
 poly(c,[-15,-8,-4,-7,4,-14,8,-10,6,-5,15,0,5,6,8,13,3,13,-5,7,-15,9,-10,0],'#422432',col,1.8);
 poly(c,[-10,-6,-2,-5,4,-10,3,-3,-4,-1],'#fb8885');
 poly(c,[-9,6,-1,5,3,9,2,3,-5,1],'#9a4255');poly(c,[-7,-4,5,-4,10,0,5,4,-7,4,-3,0],'#192532');
 line(c,3,-3,7,0,'#ffe4c2',2.8);line(c,7,0,3,3,'#ffe4c2',2.8);line(c,-12,-4,-15,-5,'#ff887e',2);line(c,-12,4,-15,5,'#ff887e',2);
 }else if(type==='shield'){
 poly(c,[-14,-13,-7,-18,8,-15,13,-9,13,10,7,16,-9,17,-16,10,-11,3,-11,-3],'#37354a',col,1.7);
 poly(c,[-11,-12,-4,-15,5,-12,3,-8,-7,-6],'#9b9fb9');poly(c,[-11,12,-4,15,5,12,3,8,-7,6],'#5f6681');
 poly(c,[-8,-6,4,-6,10,-2,10,2,4,6,-8,6,-4,0],'#221d34');line(c,6,-5,6,5,'#ffebed',2.5);
 if(e.shield){arc(c,0,0,22,-1.02,1.02,'rgba(173,157,255,.2)',8);arc(c,0,0,22,-1.02,1.02,C.violet,3.2);arc(c,0,0,25,-.52,.52,'#eedeff',1.5)}else{line(c,-1,-7,3,-11,'#ffb49b',2)}
 }else{
 c.save();c.rotate(-e.angle);for(let i=0;i<4;i++){c.rotate(PI/2);poly(c,[5,4,15,6,18,15,14,17,8,10,4,11],'#45382f','#c48f62',1.2)}c.restore();
 poly(c,[-15,-7,-7,-14,7,-13,13,-6,13,7,6,13,-7,14,-15,7],'#555156',col,1.5);poly(c,[-10,-6,-5,-9,6,-9,9,-4,9,4,5,8,-7,8,-10,5],'#332d35');
 poly(c,[-3,-5,17,-5,20,-3,20,3,16,5,-3,5],'#8b7970',col,1.2);line(c,2,-2,17,-2,'#ffe9ad',2.2);line(c,3,3,16,3,'#342c30',1.2);dot(c,-9,0,2.3,col);
 }
 c.restore();}
 function avatar(c,p,ghost=false){c.save();c.translate(p.x,p.y);c.rotate(p.angle);if(ghost)c.globalAlpha*=.55;
 c.save();c.translate(0,5);c.scale(1,.55);dot(c,0,0,16,'rgba(0,5,8,.55)');c.restore();
 poly(c,[-7,-4,-18,-8,-13,-2,-21,2,-9,5,-1,2],ghost?'#667fd8':'#2c8f8a');
 poly(c,[-11,-6,0,-10,10,-4,12,2,3,9,-9,8,-4,1],ghost?'#383d7b':'#244747',ghost?C.violet:C.aqua,1.8);
 poly(c,[-5,-6,1,-9,8,-4,9,1,3,5,-5,3,-7,-2],ghost?'#9da0eb':'#a8dace');
 poly(c,[-2,-4,3,-5,9,-2,9,1,3,2,-1,0],'#1b3032');line(c,4,-2,9,-1,ghost?'#d2baff':'#dcf9b7',2);
 poly(c,[-3,8,0,10,20,-9,22,-14,18,-11],ghost?'#d2beff':'#f5f7cd');line(c,-5,7,1,12,'#9bc6ab',2);c.restore();}
 function draw(){const c=ctx; c.setTransform(1,0,0,1,0,0);c.drawImage(off,0,0);c.setTransform(pixels,0,0,pixels,0,0);c.save();
 if(shake>.1&&!reduced)c.translate(Math.sin(real*145)*shake*.6,Math.cos(real*173)*shake*.45);
 // Continuous surface life: reflections and wind-driven rain behind the subjects.
 if(!reduced){c.beginPath();for(let i=0;i<34;i++){const x=((i*157.21+real*39)%(W+22))-8,y=((i*73.13+real*90)%(H+14))-7;c.moveTo(x,y);c.lineTo(x+1.7,y+4.5)}c.strokeStyle='rgba(174,215,218,.19)';c.lineWidth=.9;c.stroke()}
 for(const e of enemies){if(!e.alive||!e.beam)continue;const u=unit(e.beam.a),b={x:e.x+u.x*2400,y:e.y+u.y*2400};c.setLineDash([7,7]);line(c,e.x,e.y,b.x,b.y,'rgba(255,154,89,.75)',1.5);c.setLineDash([]);arc(c,e.x,e.y,25,-PI/2,-PI/2+TAU*(1-clamp(e.timer/1.05,0,1)),C.amber,2)}
 for(const b of beams){c.globalAlpha=b.life/b.max;line(c,b.a.x,b.a.y,b.b.x,b.b.y,'#fc7f5f',8);line(c,b.a.x,b.a.y,b.b.x,b.b.y,'#fff0ad',2)}c.globalAlpha=1;
 for(const s of shots){line(c,s.x-s.vx*.06,s.y-s.vy*.06,s.x,s.y,'#d96568',2.5);dot(c,s.x,s.y,4,'#ffaa87');dot(c,s.x,s.y,1.5,'#fff1bb')}
 for(const g of decoys){c.globalAlpha=clamp(g.life/.3,0,1);avatar(c,g,true);arc(c,g.x,g.y,21,sim,sim+4.8,C.violet,1)}c.globalAlpha=1;
 for(const t of trails){let f=t.life/t.max;c.globalAlpha=f*.33;line(c,t.a.x,t.a.y,t.b.x,t.b.y,t.col,t.w*1.6*f+1);c.globalAlpha=f*.85;line(c,t.a.x,t.a.y,t.b.x,t.b.y,t.col,t.w*.6*f+.8);if(f>.5){c.globalAlpha=(f-.5)*1.7;line(c,t.a.x,t.a.y,t.b.x,t.b.y,'#f1ffe6',2.5)}}c.globalAlpha=1;
 if(held!==null&&phase==='playing'&&tip){const path=aimPath(),col=cd>0?C.amber:C.aqua;let marked=[];
 for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i];line(c,a.x,a.y,b.x,b.y,'rgba(84,243,215,.12)',12);line(c,a.x,a.y,b.x,b.y,'rgba(71,244,215,.19)',5);line(c,a.x,a.y,b.x,b.y,col,1.6);for(const e of enemies)if(e.alive&&nearest(e,a,b).d<e.r+8)marked.push(e)}
 const b=path[path.length-1];if(b){const y=6;poly(c,[b.x-y,b.y,b.x,b.y-y,b.x+y,b.y,b.x,b.y+y],null,col,1.5)}
 for(const e of marked){for(let j=0;j<4;j++)arc(c,e.x,e.y,e.r+8,j*PI/2+.12,j*PI/2+.73,'#e1ffe9',2)}
 player.angle=ang(player,tip);
 }
 for(const e of enemies)if(e.alive)body(c,e);
 if(grace>.1&&entered)arc(c,player.x,player.y,20,sim,sim+PI*1.45,'rgba(131,245,216,.65)',1.1);
 avatar(c,player);
 if(recoil>0){
  const f=recoil/.22,a=player.angle-.9+(1-f)*1.8;
  c.save();c.translate(player.x,player.y);c.rotate(a);c.globalAlpha=Math.min(1,f*2);
  poly(c,[2,-7,17,-13,30,-11,41,-3,27,-7,16,-8,4,-3],'#ceffe7');
  arc(c,0,0,21,-.85,.29,'rgba(105,254,222,.7)',1.5);c.restore();
 }
 if(!entered){const pulse=(Math.sin(real*3)+1)*.5;arc(c,player.x,player.y,22+pulse*3,0,TAU,'rgba(127,253,219,.45)',1);c.save();c.textAlign='center';c.font='bold 8px monospace';c.fillStyle='#acfae0';c.fillText('YOU',player.x,player.y+34);c.restore()}
 for(const r of rings){const p=1-r.life/r.max;c.globalAlpha=(1-p)*.9;arc(c,r.x,r.y,3+r.size*(1-(1-p)**2),0,TAU,r.col,1+2*(1-p))}
 for(const p of particles){c.globalAlpha=Math.min(1,p.life*6);c.save();c.translate(p.x,p.y);c.rotate(p.ang);poly(c,[-p.r*1.7,0,p.r,-p.r*.7,p.r*.5,p.r*.7],p.col);c.restore()}c.globalAlpha=1;
 c.textAlign='center';for(const w of words){c.globalAlpha=Math.min(1,w.life*4);c.font='bold '+(w.text[0]==='×'?17:8)+'px monospace';c.lineWidth=3;c.strokeStyle='#122025';c.strokeText(w.text,w.x,w.y);c.fillStyle=w.col;c.fillText(w.text,w.x,w.y)}c.globalAlpha=1;c.textAlign='left';c.restore();
 if(damageFlash>.01){c.fillStyle='rgba(249,83,79,'+(damageFlash*.37)+')';c.fillRect(0,0,W,H)}
 }
 function step(now){if(!alive)return;let dt=prev?clamp((now-prev)/1000,0,.047):.016;prev=now;if(!paused&&!document.hidden){real+=dt;
 if(freeze>0){const used=Math.min(dt,freeze);freeze-=used;dt-=used}
 if(dt>0){recoil=Math.max(0,recoil-dt);cd=Math.max(0,cd-dt);const speed=held!==null?.12:1;tick(dt*speed);
 shake=Math.max(0,shake-dt*29);damageFlash=Math.max(0,damageFlash-dt);
 const edt=dt*(held!==null?.5:1);
 particles=particles.filter(p=>{p.x+=p.vx*edt;p.y+=p.vy*edt;p.vx*=Math.exp(-edt*3.2);p.vy*=Math.exp(-edt*3.2);p.ang+=edt*p.spin;return(p.life-=edt)>0});
 for(const w of words)w.y-=edt*23;words=words.filter(w=>(w.life-=edt)>0);
 rings=rings.filter(r=>(r.life-=edt)>0);trails=trails.filter(t=>(t.life-=edt)>0);beams=beams.filter(b=>(b.life-=edt)>0);
 if(phase==='clearing'&&(waveDelay-=dt)<=0){phase='upgrade';updateState();opts.onWaveClear?.(snapshot())}
 if((dtState+=dt)>.1){dtState=0;updateState()}
 }draw()}raf=requestAnimationFrame(step)}
 function visibility(){prev=0;cancel()}
 document.addEventListener('visibilitychange',visibility);
 const ro=new ResizeObserver(resize);ro.observe(canvas);resize();restart();raf=requestAnimationFrame(step);
 const getter=()=>snapshot();window.__arenaSnapshot=getter;
 return {getState:getter,restart,chooseUpgrade,setPaused(v){paused=!!v;cancel();prev=0;updateState()},destroy(){alive=false;cancelAnimationFrame(raf);ro.disconnect();document.removeEventListener('visibilitychange',visibility);for(const[k,v]of Object.entries(handlers))canvas.removeEventListener(k,v);if(window.__arenaSnapshot===getter)delete window.__arenaSnapshot;floor.onload=null}};
}
